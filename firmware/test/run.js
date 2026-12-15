const {lua,lauxlib,lualib,to_luastring}=require('fengari');
const L=lauxlib.luaL_newstate();lualib.luaL_openlibs(L);
const [h,s,m]=process.argv.slice(2);
if(lauxlib.luaL_loadfile(L,to_luastring(h))!==0){console.log(lua.lua_tojsstring(L,-1));process.exit(1)}
lua.lua_pushstring(L,to_luastring(s));lua.lua_pushstring(L,to_luastring(m));
if(lua.lua_pcall(L,2,0,0)!==0)console.log('ERR',lua.lua_tojsstring(L,-1));
