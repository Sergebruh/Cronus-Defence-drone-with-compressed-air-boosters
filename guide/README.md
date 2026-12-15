# Dart drone coding guide

Written 15 Dec 2026. Editable version: https://claude.ai/artifact/9qLk6Eqf3PAmPm63nXL6bL

Run **ArduPilot (ArduPlane, QuadPlane tailsitter mode)** on an **H7 flight controller**, and code the boost valve as a small **Lua script** that only opens it while every safety check passes and you hold the fire button. You won't write a flight controller from scratch: ArduPilot already flies the drone, and your code adds the boost on top.

## Overview and firmware choice

The Dart takes off pointing up like a quad, tips its nose forward, then flies on its four forward-facing props with the stub wing giving lift. That is a "copter tailsitter". Firmware has to handle that transition and let you add custom code for the valve.

| Firmware | Handles a quad tailsitter? | Custom code for the valve | Verdict |
| --- | --- | --- | --- |
| [ArduPilot](https://ardupilot.org/plane/docs/guide-tailsitter.html) (ArduPlane) | Yes, built in (`Q_TAILSIT_ENABLE = 2` for tailsitters with no control surfaces) | Yes, [Lua scripts](https://ardupilot.org/copter/docs/common-lua-scripts.html) on the SD card | **Use this** |
| PX4 | Yes (VTOL tailsitter airframes) | Harder: C++ modules, rebuild firmware | Workable, but steeper for a first build |
| Betaflight / INAV | No real transition logic | Limited | Fine for racing quads, wrong tool here |

What this means for the parts list: the build plan says "F7 or H7" flight controller. Pick an **H7** board with an SD card slot (for example a Matek H743 class board). Lua scripting needs at least 2 MB flash, and ArduPilot does not run scripts on F4 boards. You will also want the **GPS** already on the list, and an **airspeed sensor** (pitot) is a good addition (guess, about £25) so the plane modes know how fast the wing is going.

## Hardware and wiring

Everything plugs into the flight controller (FC); the valve servo is just one more output channel. Pin numbers vary by board, so check your board's wiring page.

| Part | Connects to | Setting in ArduPilot |
| --- | --- | --- |
| 4-in-1 ESC (motors 1 to 4) | FC motor pads M1 to M4 | `SERVO1..4_FUNCTION` = 33, 34, 35, 36 (motors 1 to 4) |
| ExpressLRS receiver | A spare UART (TX/RX) | `SERIALn_PROTOCOL = 23` (RCIN) |
| GPS (M10) | Another UART + I2C for the compass | `SERIALn_PROTOCOL = 5` (GPS) |
| Valve servo (20 kg·cm) | Output 5 signal wire only; power from the separate 6 V 3 A BEC | `SERVO5_FUNCTION = 94` (Script Out 1) |
| Airspeed sensor (optional) | I2C | `ARSPD_TYPE` for your sensor |
| Battery voltage/current | FC power pads (from ESC) | `BATT_MONITOR = 4`, then calibrate |
| Buzzer | FC buzzer pads | none |

Two wiring rules matter for the boost. First, never power the valve servo from the FC's own 5 V rail: a 20 kg·cm servo under load can pull the FC's voltage down and reboot it mid-flight. Second, join the BEC ground to the FC ground, or the signal won't work.

The manual on/off ASA valve stays as your physical safety: the tank can't reach the ball valve until you turn it on by hand. Code is the second layer, not the only one.

## Install firmware and first setup

Do all of this with the **props off**.

1. Install [Mission Planner](https://ardupilot.org/planner/) on a Windows PC (or QGroundControl on a Mac).
2. Plug the FC in by USB. In Mission Planner go to Setup, Install Firmware, and choose **Plane** (not Copter: tailsitters live in ArduPlane). If your board isn't detected, download the `arduplane_with_bl.hex` for your exact board from firmware.ardupilot.org and flash it with the board's DFU button held down.
3. Connect, then open Config, Full Parameter List. Set `Q_ENABLE = 1`, write, and reboot. The `Q_` parameters appear.
4. Run the setup wizards: Frame (next section), Accelerometer calibration, Compass calibration, Radio calibration, ESC calibration (or set DShot with `Q_M_PWM_TYPE = 6` for DShot600, a guess that suits a modern 4-in-1 ESC).
5. Set up flight modes on a 6-position switch or two switches. Start with **QSTABILIZE**, **QHOVER** and **QLOITER** (hover modes), then **FBWA** (plane, wings level) once hovering is solid.
6. Put an SD card in the FC. Set `SCR_ENABLE = 1` and reboot; this creates the `APM/scripts` folder where the boost script goes.

Save a copy of the whole parameter list (Config, Full Parameter List, Save) after every session. It's your undo button.

## Tailsitter configuration

These are starting values. Ones marked *guess* come from the Dart's design numbers, not from a flown aircraft, so expect to change them.

| Parameter | Start value | What it does |
| --- | --- | --- |
| `Q_ENABLE` | 1 | Turns on the VTOL (quad) side |
| `Q_TAILSIT_ENABLE` | 2 | Copter tailsitter with no control surfaces: the motors steer in every mode |
| `Q_FRAME_CLASS` | 1 | Quad |
| `Q_FRAME_TYPE` | 1 (X), or 17 if you use a No Yaw Torque layout | Motor mixing; match how your props are placed |
| `Q_OPTIONS` | bit 18 set | Won't arm unless in a hover mode, so motors can't surprise you on the ground |
| `Q_TAILSIT_ANGLE` | 45 | Nose-down angle before the transition counts as done |
| `Q_TAILSIT_RAT_FW` | 50 deg/s (*guess*) | How fast it tips forward |
| `Q_TAILSIT_RAT_VT` | 50 deg/s (*guess*) | How fast it pitches back up to hover |
| `Q_M_THST_HOVER` | about 0.35 (*guess*: 1.89 kg needs 18.5 N, four motors give about 108 N) | Hover throttle; ArduPilot learns it, but a sane start helps |
| `AHRS_ORIENTATION` | as mounted, for **forward flight** | Orientation is set for plane flight, the tailsitter's "normal" pose |

Mount the FC so its arrow points out of the **nose**. Do the accelerometer calibration and level trim with the Dart lying flat as if in forward flight, not standing on its tail ([ArduPilot tailsitter guide](https://ardupilot.org/plane/docs/guide-tailsitter.html)). If you get a "DCM roll/pitch inconsistent" error, lay it flat for 30 seconds after power-up, then stand it up.

The one non-standard thing about the Dart is the CG at 260 mm from the nose. Check it balances there with the tank full, because the guide warns a forward or backward-leaning CG is "especially problematic" on tailsitters with no control surfaces.

## Tuning, step by step

Tune hover first, then forward flight, then the boost. Each stage depends on the one before.

1. **Notch filter.** Hover for a minute in QSTABILIZE, download the log, and use the [filter review tool](https://firmware.ardupilot.org/Tools/WebTools/FilterReview/) to set the harmonic notch (`INS_HNTCH_*`). This removes motor vibration from the gyro, and every later step works better.
2. **Hover tune.** Use QAUTOTUNE ([tailsitter tuning guide](https://ardupilot.org/plane/docs/tailsitter-tuning-guide.html)) on a calm day, roll axis then pitch then yaw. If it wobbles, halve `Q_A_RAT_RLL_P` and `Q_A_RAT_PIT_P` and try again.
3. **Transitions.** In QLOITER at 30 m height, switch to FBWA. It tips forward. Switch back to QHOVER and it pitches up. Repeat until both feel smooth, adjusting `Q_TAILSIT_RAT_FW` and `Q_TAILSIT_RAT_VT`.
4. **Forward flight.** In FBWA, fly gentle laps. Tune the plane-mode rate gains with AUTOTUNE mode. On the Dart these gains steer by changing motor speeds, so they're the same motors you tuned in hover.
5. **Speed runs.** Only now open the throttle fully. The sim says about 275 km/h on props alone; check your real speed in the GPS log.

Keep a notes file: date, wind, what you changed, what happened. It makes tuning far faster.

## Coding the boost valve

The boost is one Lua script, `dart_boost.lua` (in [`firmware/scripts/`](../firmware/scripts/dart_boost.lua); the full parameter file is [`firmware/dart.param`](../firmware/dart.param)), saved to `APM/scripts` on the FC's SD card. It runs 50 times a second and opens the valve only while **every** check below passes. If any check fails while the valve is open, it shuts at once.

**Radio setup first.** Put a 2-position *safe/arm* switch on channel 7 (`RC7_OPTION = 300`, Scripting1) and a spring-loaded *fire* button on channel 8 (`RC8_OPTION = 301`, Scripting2). Set `SERVO5_FUNCTION = 94` and `SERVO5_TRIM` to the closed position.

The valve opens only if all of these are true:

- the drone is armed and the radio link is good
- the safe/arm switch is in ARM
- it's in a plane mode (FBWA, FBWB or CRUISE), never a hover mode
- it's flying roughly level (pitch within 30°), at least 20 m up and faster than 25 m/s
- you are holding the fire button (let go and it closes, like a dead man's switch)
- it hasn't already fired this flight, and it has been open less than 4 s

```lua
-- dart_boost.lua : opens the boost ball valve only when it is safe
local VALVE_FN    = 94           -- SERVO5_FUNCTION = 94 (Script Out 1)
local CLOSED_PWM  = 1000         -- find both values on the bench
local OPEN_PWM    = 2000
local MAX_OPEN_MS = 4000         -- tank is empty after about 3.5 s
local MIN_ALT_M   = 20
local MIN_SPEED   = 25           -- m/s over the ground
local MAX_PITCH   = math.rad(30)
local PLANE_MODES = {[5]=true, [6]=true, [7]=true}  -- FBWA, FBWB, CRUISE

local arm_sw  = rc:find_channel_for_option(300)  -- safe/arm switch
local fire_sw = rc:find_channel_for_option(301)  -- fire button

local open_since = nil
local used = false
local fire_was_down = false

local function close_valve(reason)
  SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  if open_since then gcs:send_text(4, "Boost closed: " .. reason) end
  open_since = nil
end

local function safe_to_fire()
  if not arming:is_armed() then return false, "disarmed" end
  if not rc:has_valid_input() then return false, "no radio" end
  if arm_sw:get_aux_switch_pos() ~= 2 then return false, "safe switch" end
  if not PLANE_MODES[vehicle:get_mode()] then return false, "not plane mode" end
  if math.abs(ahrs:get_pitch()) > MAX_PITCH then return false, "pitch" end
  local down = ahrs:get_relative_position_D_home()
  if (not down) or (-down < MIN_ALT_M) then return false, "too low" end
  if ahrs:groundspeed_vector():length() < MIN_SPEED then return false, "too slow" end
  return true, ""
end

function update()
  if not arm_sw or not fire_sw then
    SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
    gcs:send_text(0, "Boost: set RC7_OPTION=300 and RC8_OPTION=301")
    return update, 5000
  end

  local ok, why = safe_to_fire()
  local fire_down = fire_sw:get_aux_switch_pos() == 2
  local now = millis():toint()

  if open_since then
    if not ok then close_valve(why)
    elseif now - open_since > MAX_OPEN_MS then close_valve("time limit")
    elseif not fire_down then close_valve("button released") end
  elseif fire_down and not fire_was_down then
    if used then
      gcs:send_text(4, "Boost: already used, land and refill")
    elseif ok then
      open_since = now
      used = true
      SRV_Channels:set_output_pwm(VALVE_FN, OPEN_PWM)
      gcs:send_text(6, "Boost FIRE")
    else
      gcs:send_text(4, "Boost blocked: " .. why)
    end
  else
    SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  end

  if not arming:is_armed() then used = false end
  fire_was_down = fire_down
  return update, 20
end

SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
gcs:send_text(6, "Dart boost script loaded")
return update, 1000
```

How to read it: `safe_to_fire()` is the list of checks, and `update()` runs every 20 ms. The fire button only counts on the moment you *press* it, so holding it down while the drone climbs into the safe zone won't fire it by surprise.

The function names come from ArduPilot's Lua bindings as of version 4.5/4.6 (*check them against the `docs.lua` file for the version you install*; names do change between releases). The 20 m, 25 m/s and 30° limits are *guesses* to start safe; change the numbers at the top.

**Test it in the simulator before the real drone.** Mission Planner's Simulation tab runs ArduPlane on your PC (SITL) and runs Lua scripts too. Load the script, fly a simulated plane, flick the switches, and watch the "Boost blocked: …" messages tell you which check stopped it.

## Failsafes

Set these before the first flight, so the drone does something sensible when things go wrong.

| Problem | Setting | What the Dart does |
| --- | --- | --- |
| Radio link lost | `THR_FAILSAFE = 1`, `FS_LONG_ACTN = 1` (RTL), `Q_OPTIONS` bit 5 so RTL lands as a quad | Boost script closes the valve, flies home, hovers down |
| Battery low | `BATT_LOW_VOLT = 21.0`, `BATT_FS_LOW_ACT` = RTL (*guess* for 6S under load) | Returns home with power to spare |
| Battery critical | `BATT_CRT_VOLT = 19.8`, `BATT_FS_CRT_ACT` = QLAND (*guess*) | Lands where it is |
| Flies too far | Geofence: `FENCE_ENABLE = 1`, `FENCE_RADIUS = 300`, `FENCE_ALT_MAX = 110` | Turns back before leaving your field or going above 120 m |
| Script crashes | Pre-flight check, see below | Valve should stay where `SERVO5_TRIM` puts it |

The battery matters more than usual: the sim shows a 6S 1400 mAh pack drains in about 47 s at full power, so the low-voltage failsafe will trigger quickly on speed runs.

On the bench, check what the valve does when the script stops: open the valve, then set `SCR_ENABLE = 0` and reboot. If it doesn't return to closed, adjust `SERVO5_TRIM` until it does. Never fly until a dead script means a closed valve.

## Bench and flight test order

Go in this order and don't skip ahead. Each step needs the last one to pass. Props stay off until step 6; the tank stays **empty** until step 10.

1. **Simulator.** Fly ArduPlane SITL with your parameter file and the boost script. Try every "Boost blocked" reason.
2. **Power-up check.** FC on USB only: sensors healthy, compass calibrated, horizon moves the right way when you tilt it.
3. **Radio check.** Every stick and switch moves the right channel; mode switch shows the right modes; RC7 and RC8 show in the Messages tab.
4. **Motor order and direction.** Battery in, props off. Use Mission Planner's Motor Test to spin each one; check order and spin direction match the frame diagram.
5. **Valve servo, empty tank.** Use `SERVO5_TRIM`, MIN and MAX to find exact closed and open positions on the ball valve with no binding. Run the dead-script check from Failsafes.
6. **Tethered hover.** Props on, tied to a heavy weight with 1 m of cord. QSTABILIZE, gentle throttle, check it holds attitude.
7. **Free hover.** In an open field, QHOVER at 5 to 10 m. Notch filter, then QAUTOTUNE.
8. **Transitions.** At 30 m, switch to FBWA and back, many times.
9. **Forward flight.** Laps in FBWA, then AUTOTUNE, then full-throttle runs.
10. **Air system pressure test, on the ground.** Fill the tank (310 bar) with the drone strapped down, safe valve OFF. Check for leaks with soapy water. Never stand in line with the nozzle or the tank ends.
11. **Static boost test.** Drone strapped to a bench, props off, script edited to skip the speed and height checks (a separate test copy, never flown). Fire once to see the valve open and close in time.
12. **First flight boost.** Small fill (around 100 bar, *guess*), FBWA, straight line, well over 20 m up. Then work up to a full fill.

A 310 bar tank stores a lot of energy. Use only a certified HPA tank in date, fill it from a proper station or pump, and get someone experienced with HPA paintball or airgun gear to check the air side before step 10.

## UK rules in brief

At 1.89 kg the Dart needs both a **Flyer ID** and an **Operator ID**, and as a home-built drone it flies in the **A3 "far from people"** subcategory ([CAA: what you need to fly legally](https://www.caa.co.uk/drones/open-category/drone-code/getting-what-you-need-to-fly-legally/)).

- **Flyer ID:** pass the free online CAA theory test.
- **Operator ID:** register with the CAA and put the number on the drone. You must be 18 or over; if you're younger, a parent or guardian registers it.
- **Where (A3):** at least 150 m from houses, parks, shops and industrial areas, and at least 50 m from people who aren't involved. In practice that means a big empty farm field, with the landowner's permission.
- **Height and sight:** stay under 120 m and keep the drone in your own sight. If you fly with FPV goggles, you need a spotter beside you.
- **Airspace:** check the area on an app such as Drone Assist before flying; RAF Wittering is about 15 km north of Oundle and has restricted airspace around it (*check the exact zone*).
- **Remote ID:** home-built drones over 100 g with a camera need Direct Remote ID from 1 January 2028 ([CAA Remote ID](https://www.caa.co.uk/drones/drone-regulations/policy-programmes/remote-id-rid/)).
- **Clubs:** joining a club affiliated to the BMFA or FPV UK gives you insurance and a club field, which is the easiest legal place to test something this fast (*worth checking clubs near Peterborough*).

No UK rule covers a compressed-air booster specifically, but a 280 to 390 km/h aircraft is far outside normal hobby speeds. Keep every boost run well inside your field, pointing away from people, roads and buildings.

## Sources

- [ArduPilot: Tailsitter planes](https://ardupilot.org/plane/docs/guide-tailsitter.html)
- [ArduPilot: Tailsitter VTOL tuning](https://ardupilot.org/plane/docs/tailsitter-tuning-guide.html)
- [ArduPilot: Lua scripts](https://ardupilot.org/copter/docs/common-lua-scripts.html)
- [CAA: Getting what you need to fly legally](https://www.caa.co.uk/drones/open-category/drone-code/getting-what-you-need-to-fly-legally/)
- [CAA: Remote ID](https://www.caa.co.uk/drones/drone-regulations/policy-programmes/remote-id-rid/)
- Dart design and parts: [dart-boost-drone repo](https://github.com/Sergebruh/dart-boost-drone)
