-- valve_bench_test.lua : BENCH ONLY. Props off, drone strapped down.
-- Lets you open the boost valve with the fire button while DISARMED, to find the
-- servo end points and test the air system. Refuses to work if the drone is armed.
-- Never put this on the SD card at the same time as dart_boost.lua (both drive output 94).

local VALVE_FN    = 94
local CLOSED_PWM  = 1000   -- copy your final values into dart_boost.lua
local OPEN_PWM    = 2000
local MAX_OPEN_MS = 4000

local arm_sw  = rc:find_channel_for_option(300)
local fire_sw = rc:find_channel_for_option(301)
local open_since = nil
local last_note = 0
local timed_out = false   -- after a time-out, release the button before it opens again

local function close_valve()
  SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  open_since = nil
end

function update()
  local now = millis():toint()
  if not arm_sw or not fire_sw then
    close_valve()
    gcs:send_text(0, "Bench: set RC7_OPTION=300 and RC8_OPTION=301")
    return update, 5000
  end

  if arming:is_armed() then
    close_valve()
    if now - last_note > 5000 then
      gcs:send_text(0, "BENCH SCRIPT LOADED WHILE ARMED: remove it before flight")
      last_note = now
    end
    return update, 20
  end

  local safe_on = arm_sw:get_aux_switch_pos() == 2
  local fire_down = fire_sw:get_aux_switch_pos() == 2

  if not fire_down then timed_out = false end

  if safe_on and fire_down and not timed_out then
    if not open_since then
      open_since = now
      SRV_Channels:set_output_pwm(VALVE_FN, OPEN_PWM)
      gcs:send_text(6, "Bench: valve OPEN")
    elseif now - open_since > MAX_OPEN_MS then
      close_valve()
      timed_out = true
      gcs:send_text(4, "Bench: time limit, valve closed")
    end
  elseif open_since then
    gcs:send_text(6, string.format("Bench: valve closed after %d ms", now - open_since))
    close_valve()
  else
    SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  end
  return update, 20
end

SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
gcs:send_text(4, "Valve BENCH script loaded: not for flight")
return update, 1000
