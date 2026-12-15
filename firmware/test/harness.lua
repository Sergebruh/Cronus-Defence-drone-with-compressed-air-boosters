-- Desktop test: runs a Dart script against fake ArduPilot sensors and checks the valve logic.
-- Usage (from the repo root): npm install fengari, then
--   node firmware/test/run.js firmware/test/harness.lua firmware/scripts/dart_boost.lua flight
--   node firmware/test/run.js firmware/test/harness.lua firmware/bench/valve_bench_test.lua bench
local script_path, mode = ...
local S = {armed=false, valid=true, sw=0, fire=0, mode=5, pitch=0, down=-50, speed=40, t=0, out=nil, msgs={}}
local function U32(v) return {toint=function() return v end} end
function millis() return U32(S.t) end
local function chan(k) return {get_aux_switch_pos=function() return S[k] end} end
rc = {find_channel_for_option=function(_,o) if o==300 then return chan('sw') else return chan('fire') end end,
      has_valid_input=function() return S.valid end}
SRV_Channels = {set_output_pwm=function(_,fn,p) S.out=p end}
gcs = {send_text=function(_,sev,t) S.msgs[#S.msgs+1]=t end}
arming = {is_armed=function() return S.armed end}
vehicle = {get_mode=function() return S.mode end}
ahrs = {get_pitch=function() return S.pitch end, get_relative_position_D_home=function() return S.down end,
        groundspeed_vector=function() return {length=function() return S.speed end} end}
local f = assert(loadfile(script_path))
local fn = f()
local function step(n) for i=1,(n or 1) do S.t=S.t+20; fn=fn() end end
local function check(name, cond) print((cond and "PASS " or "FAIL ")..name.."  out="..tostring(S.out).."  last="..tostring(S.msgs[#S.msgs])) end
step()
if mode=="flight" then
  S.fire=2; step(); check("disarmed: closed", S.out==1000); S.fire=0; step()
  S.armed=true; S.sw=2; S.fire=2; step(); check("armed+ok: opens", S.out==2000)
  step(10); check("held: stays open", S.out==2000)
  S.fire=0; step(); check("release: closes", S.out==1000)
  S.fire=2; step(); check("second shot blocked", S.out==1000); S.fire=0; step()
  S.armed=false; step(); S.armed=true; step()
  S.fire=2; step(); check("re-armed: opens", S.out==2000)
  step(210); check("4 s limit", S.out==1000); S.fire=0; step()
  S.armed=false; step(); S.armed=true; step()
  S.speed=10; S.fire=2; step(); check("too slow: blocked", S.out==1000); S.fire=0; S.speed=40; step()
  S.mode=17; S.fire=2; step(); check("hover mode: blocked", S.out==1000); S.fire=0; S.mode=5; step()
  S.sw=0; S.fire=2; step(); check("safe switch: blocked", S.out==1000); S.fire=0; S.sw=2; step()
  S.fire=2; step(); check("opens", S.out==2000); S.valid=false; step(); check("radio lost: closes", S.out==1000)
  S.valid=true; step(); check("held through recovery: stays closed", S.out==1000)
else
  S.sw=2; S.fire=2; step(); check("bench disarmed: opens", S.out==2000)
  step(210); check("bench 4 s limit", S.out==1000); step(5); check("bench held after limit: stays closed", S.out==1000)
  S.fire=0; step(); S.fire=2; step(); check("bench re-press: opens", S.out==2000)
  S.armed=true; step(); check("bench armed: closes", S.out==1000)
end
