# Dart firmware files

Everything you load onto the flight controller. Read [the coding guide](../guide/README.md) first; it explains each step.

| File | What it is | Where it goes |
| --- | --- | --- |
| `dart.param` | Starting ArduPlane parameters: tailsitter setup, motor and valve outputs, boost switches, failsafes, geofence | Mission Planner: Config > Full Parameter List > Load from file > Write Params |
| `scripts/dart_boost.lua` | The flight boost script. Opens the valve only while armed, safe switch on ARM, in FBWA/FBWB/CRUISE, roughly level, above 20 m, over 25 m/s, and while you hold fire. One shot per flight, 4 s max. | `APM/scripts/` on the FC's SD card |
| `bench/valve_bench_test.lua` | Bench-only script to find the valve servo end points and test the air system while disarmed. Refuses to work when armed. | `APM/scripts/` **instead of** `dart_boost.lua`, only on the bench |
| `test/` | Desktop test that runs either script against fake sensors and checks every safety rule | Your PC only |

## Order of use

1. Flash **ArduPlane** onto an **H7** flight controller (F4 boards can't run Lua).
2. Load `dart.param`, write, reboot. Then run the Mission Planner wizards: frame orientation, accelerometer (lying flat, as in forward flight), compass, radio, ESC.
3. Set up your radio: channel 7 = 2-position switch, channel 8 = spring-loaded button.
4. Props off, tank empty: copy `bench/valve_bench_test.lua` to `APM/scripts/`, reboot, and find the servo values that fully close and fully open the ball valve. Put them in `SERVO5_MIN`, `SERVO5_MAX`, `SERVO5_TRIM` (closed) and in `CLOSED_PWM` / `OPEN_PWM` at the top of both scripts.
5. Delete the bench script from the SD card. Copy `scripts/dart_boost.lua` in its place and reboot. You should see "Dart boost script loaded" in the Messages tab.
6. Follow the guide's test order: simulator, hover, transitions, forward flight, then boost.

## Before you trust it

- The scripts pass the desktop test in `test/`, but they haven't run on a real flight controller or in ArduPilot's simulator yet. Try them in Mission Planner's simulator (SITL) first.
- Function names match ArduPilot's Lua bindings on the master branch (December 2026). If your version complains, check `docs.lua` for that version.
- Values marked GUESS in `dart.param` come from the design numbers. Tune them from real flights.
- Your board's serial ports (receiver, GPS) aren't in the file, because they differ from board to board. Set them using your board's wiring page.

To run the desktop test (needs Node.js):

```
npm install fengari
node firmware/test/run.js firmware/test/harness.lua firmware/scripts/dart_boost.lua flight
node firmware/test/run.js firmware/test/harness.lua firmware/bench/valve_bench_test.lua bench
```
