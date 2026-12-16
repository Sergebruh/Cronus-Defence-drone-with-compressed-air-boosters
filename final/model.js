// Cronus airframe as separate component meshes, in millimetres in the body frame: nose tip at x = 0, tail at x = 540,
// y and z across the body (+y up in cruise; the nose points to -x, so +z is the left side), rotor arms at 45 degrees.
// Two booster pods sit 80 mm either side: left at z = +80, right at z = -80. Every component is its own group, so the exploded view moves real parts.
// PARTS is the component table: quantity, material, mass and the station of its centre of mass. The masses add up to the
// figures the flight physics uses (airframe, and the two tanks with their regulators). rz is the sideways offset of a part, mm.
(function(root){
const PARTS=[
 {id:'pitot',name:'Pitot probe',qty:1,mat:'Stainless steel tube, 3 mm',mass:5,x:-14,fn:'Airspeed sensor. Total-pressure port ahead of the nose, read by the flight controller.'},
 {id:'nose',name:'Nose cone',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:22,x:42,fn:'Elliptical fairing over the avionics bay. Carries the camera window.'},
 {id:'cam',name:'Camera module',qty:1,mat:'19 mm sensor board, glass lens',mass:11,x:26,fn:'Forward camera, canted 30° down so the horizon stays in frame in cruise.'},
 {id:'gnss',name:'GNSS module',qty:1,mat:'Ceramic patch antenna on FR-4',mass:9,x:40,fn:'Position and ground speed. Sits under the upper skin with a clear view of the sky in cruise.'},
 {id:'fc',name:'Flight controller',qty:1,mat:'H7 processor, IMU and barometer',mass:9,x:50,fn:'Runs the tailsitter control loops and the boost valve logic.'},
 {id:'pdb',name:'Power distribution board',qty:1,mat:'FR-4, 2 oz copper',mass:12,x:61,fn:'Feeds the four speed controllers from the pack and measures pack current.'},
 {id:'chassis',name:'Main chassis',qty:1,mat:'Carbon plate, 2 mm',mass:58,x:173,fn:'Three bulkheads, the battery tray and two rails. Every load path into the shell goes through it.'},
 {id:'batt',name:'Battery',qty:1,mat:'LiPo, 6S 1400 mAh, 22.2 V',mass:235,x:118,fn:'Powers the four motors and the avionics. Drains in about 47 s at full throttle.'},
 {id:'lead',name:'Battery lead and connector',qty:1,mat:'12 AWG silicone wire, XT60',mass:14,x:70,fn:'Carries up to 180 A from the pack to the distribution board.'},
 {id:'rx',name:'Receiver',qty:1,mat:'2.4 GHz, two antennas',mass:3,x:145,fn:'Radio link for control, arming and the boost command.'},
 {id:'shell',name:'Fuselage shell',qty:2,mat:'Carbon fibre, 0.35 mm skin',mass:56,x:250,len:360,fn:'95 mm outer diameter. Two halves, split along the wing line, close over the electronics and the bay behind them.'},
 {id:'wing',name:'Stub wing',qty:2,mat:'Carbon skin on a foam core',mass:42,x:300,rz:166,fn:'350 cm² in total, 9 % thick symmetric section, mounted on the booster pods. Carries the weight in cruise so the props can push forward.'},
 {id:'ring',name:'Motor mount ring',qty:1,mat:'7075 aluminium',mass:22,x:178,fn:'Clamps round the shell and takes the four arms.'},
 {id:'arms',name:'Carbon fibre arm',qty:4,mat:'Carbon tube, 10 mm',mass:36,x:178,ry:66,fn:'Holds each motor 142 mm off the axis, clear of the shell.'},
 {id:'esc',name:'Electronic speed controller',qty:4,mat:'45 A, three-phase bridge',mass:36,x:186,ry:64,fn:'Commutates one motor. Mounted on the arm, in the propeller wash, for cooling.'},
 {id:'mount',name:'Motor mount',qty:4,mat:'7075 aluminium',mass:20,x:176,ry:100,fn:'Clamps on the arm tip and carries the motor on four screws.'},
 {id:'motor',name:'Electric motor',qty:4,mat:'Brushless outrunner, 2806.5',mass:152,x:162,ry:100,fn:'About 27 N of static thrust each on 6S (estimate).'},
 {id:'prop',name:'Propeller',qty:4,mat:'7 × 7.5 in, glass-filled nylon',mass:24,x:150,ry:100,fn:'178 mm diameter, 95 m/s pitch speed. Opposite pairs turn in opposite directions.'},
 {id:'wires',name:'Wiring harness and connectors',qty:1,mat:'Silicone wire, 16 to 26 AWG',mass:26,x:170,fn:'Motor phases, power trunk and the valve servo lead.'},
 {id:'fast',name:'Structural fasteners',qty:32,mat:'M3 steel socket-head screws',mass:23,x:198,fn:'Sixteen hold the motors, twelve the bulkheads, four clamp the mount ring.'},
 {id:'podL',name:'Booster pod, left',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:40,x:340,rz:80,side:'L',fn:'64 mm fairing beside the fuselage, 80 mm left of the centre line. Houses the left booster and carries the left wing.'},
 {id:'tankL',name:'Air tank, left',qty:1,mat:'Carbon-wrapped aluminium liner',mass:260,x:306,len:217,rz:80,side:'L',fn:'0.4 L at up to 310 bar, its own supply: the left booster never draws on the other tank.'},
 {id:'regL',name:'Regulator, left',qty:1,mat:'Aluminium piston regulator with pressure transducer',mass:98,x:432,rz:80,side:'L',fn:'Drops tank pressure to the 40 bar set pressure. Its transducer reports the left tank pressure to the flight controller.'},
 {id:'valveL',name:'Valve and servo, left',qty:1,mat:'Stainless ball valve, metal-gear micro servo',mass:50,x:458,rz:80,side:'L',fn:'Opens the left booster on its own command. Full open in 0.10 s; a part-open setting sets its intensity.'},
 {id:'nozzleL',name:'Nozzle, left',qty:1,mat:'7075 aluminium, with feed line',mass:20,x:498,rz:80,side:'L',fn:'Convergent-divergent, area ratio 4.47. 80 mm off the centre line, so on its own it turns the airframe.'},
 {id:'podR',name:'Booster pod, right',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:40,x:340,rz:-80,side:'R',fn:'64 mm fairing beside the fuselage, 80 mm right of the centre line. Houses the right booster and carries the right wing.'},
 {id:'tankR',name:'Air tank, right',qty:1,mat:'Carbon-wrapped aluminium liner',mass:260,x:306,len:217,rz:-80,side:'R',fn:'0.4 L at up to 310 bar, its own supply: the right booster never draws on the other tank.'},
 {id:'regR',name:'Regulator, right',qty:1,mat:'Aluminium piston regulator with pressure transducer',mass:98,x:432,rz:-80,side:'R',fn:'Drops tank pressure to the 40 bar set pressure. Its transducer reports the right tank pressure to the flight controller.'},
 {id:'valveR',name:'Valve and servo, right',qty:1,mat:'Stainless ball valve, metal-gear micro servo',mass:50,x:458,rz:-80,side:'R',fn:'Opens the right booster on its own command. Full open in 0.10 s; a part-open setting sets its intensity.'},
 {id:'nozzleR',name:'Nozzle, right',qty:1,mat:'7075 aluminium, with feed line',mass:20,x:498,rz:-80,side:'R',fn:'Convergent-divergent, area ratio 4.47. 80 mm off the centre line, so on its own it turns the airframe.'},
 {id:'tail',name:'Tail cone',qty:1,mat:'Carbon fibre, 0.35 mm skin',mass:36,x:478,fn:'Closes the fuselage behind the electronics bay and takes the landing leg sockets.'},
 {id:'legs',name:'Tail fin and leg',qty:4,mat:'Carbon plate fin 1.2 mm, carbon rod, TPU foot',mass:103,x:530,ry:55,fn:'74 cm² fin round each leg. Together they keep the nose into the airflow, so one booster turns the airframe instead of spinning it. It stands on its tail on the four feet.'}
];
const AIRX=306,TANKLEN=217,PODZ=80;
// the Cronus mark, traced from the supplied artwork: one even-odd path in a 489 x 384 box
const LOGO='M232.00 383.31C232.00 382.93 231.83 382.31 231.62 381.92C231.42 381.53 231.04 380.30 230.78 379.19C230.22 376.77 229.07 372.82 228.59 371.67C228.40 371.21 228.12 370.31 227.98 369.67C227.84 369.03 227.32 367.07 226.83 365.33C226.33 363.59 225.81 361.72 225.66 361.17C225.37 360.08 224.67 357.67 223.84 354.91C223.55 353.95 222.88 351.52 222.35 349.50C221.82 347.48 221.14 345.08 220.84 344.17C219.74 340.79 219.26 339.08 218.35 335.33C217.93 333.62 216.71 329.41 216.42 328.67C216.11 327.90 215.48 325.77 214.69 322.83C213.77 319.42 212.05 313.75 211.60 312.67C211.42 312.21 210.99 310.86 210.66 309.67C209.66 306.07 208.69 302.87 208.39 302.17C208.23 301.80 207.92 300.97 207.70 300.33C205.02 292.56 204.32 290.62 203.74 289.33C203.36 288.51 202.53 286.48 201.88 284.83C201.24 283.18 200.19 280.78 199.55 279.50C198.92 278.22 197.93 276.19 197.37 275.00C196.81 273.81 196.00 272.23 195.58 271.50C185.20 253.37 174.32 240.81 147.50 216.00C144.66 213.37 138.72 208.06 131.68 201.83C130.85 201.10 128.74 199.21 127.00 197.63C123.58 194.53 122.79 194.00 121.61 194.00C120.66 194.01 115.40 192.93 106.17 190.83C98.99 189.20 97.69 188.90 96.17 188.46C94.58 188.01 91.36 187.16 85.50 185.63C84.03 185.25 82.46 184.78 82.00 184.59C81.54 184.40 80.72 184.13 80.17 183.98C79.62 183.84 78.34 183.43 77.33 183.07C76.33 182.71 74.38 182.08 73.00 181.68C71.62 181.28 70.05 180.75 69.50 180.51C68.95 180.26 67.83 179.80 67.00 179.49C66.17 179.18 65.20 178.80 64.83 178.65C64.47 178.50 62.74 177.83 61.00 177.15C59.26 176.48 57.08 175.59 56.17 175.17C55.25 174.75 53.68 174.06 52.67 173.63C46.91 171.19 37.33 165.83 30.69 161.32C18.94 153.34 10.05 143.72 5.10 133.67C-1.44 120.39 -1.70 105.93 4.34 91.67C6.86 85.72 9.82 80.61 14.00 75.04C16.15 72.16 23.21 64.44 26.52 61.32C30.86 57.24 38.27 51.31 43.17 48.01C52.26 41.87 56.95 38.99 63.67 35.45C65.41 34.53 67.13 33.61 67.50 33.41C67.87 33.21 69.37 32.49 70.83 31.81C72.30 31.13 73.95 30.37 74.50 30.12C75.05 29.86 75.73 29.53 76.00 29.37C76.85 28.88 79.56 27.67 79.81 27.67C79.94 27.67 80.89 27.28 81.94 26.82C82.98 26.35 84.36 25.73 85.00 25.44C85.64 25.16 86.56 24.72 87.05 24.46C87.54 24.21 88.11 24.00 88.31 24.00C88.63 24.00 92.65 22.50 97.67 20.50C98.31 20.25 100.48 19.52 102.50 18.88C106.11 17.74 107.36 17.32 109.67 16.48C111.34 15.88 115.11 14.78 117.91 14.06C119.24 13.73 120.43 13.35 120.55 13.23C120.68 13.10 121.25 13.00 121.83 13.00C122.40 13.00 123.16 12.78 123.52 12.51C123.88 12.24 124.53 12.02 124.97 12.01C125.41 12.00 126.54 11.78 127.47 11.50C128.90 11.08 133.26 10.08 138.33 9.00C138.97 8.86 140.17 8.58 141.00 8.37C142.79 7.93 153.79 5.89 157.33 5.35C158.71 5.14 160.96 4.76 162.33 4.51C165.80 3.87 169.66 3.32 173.00 2.99C174.56 2.84 177.41 2.56 179.33 2.36C187.08 1.58 202.12 0.60 212.57 0.21C214.04 0.15 213.99 0.65 212.45 1.48C211.09 2.21 205.20 5.60 204.30 6.17C204.01 6.35 202.98 6.95 202.02 7.50C201.06 8.05 199.80 8.81 199.22 9.18C198.64 9.56 196.14 11.10 193.67 12.61C186.88 16.75 183.24 19.07 181.91 20.08C181.25 20.59 180.63 21.00 180.52 21.00C180.32 21.00 171.74 26.98 170.17 28.23C169.62 28.66 167.37 30.35 165.17 31.99C160.03 35.80 155.36 39.88 149.39 45.76C143.46 51.60 140.60 55.11 135.74 62.52C135.05 63.57 132.42 69.04 131.83 70.67C130.19 75.19 129.58 79.00 129.80 83.50C129.97 87.00 131.01 92.12 131.69 92.82C131.86 92.99 132.00 93.36 132.00 93.63C132.00 94.47 134.35 99.04 135.96 101.33C139.08 105.78 142.63 109.53 148.17 114.21C149.27 115.14 150.62 116.18 151.17 116.53C151.72 116.88 152.99 117.78 154.00 118.53C159.73 122.80 172.02 129.48 181.83 133.66C182.20 133.82 183.81 134.56 185.41 135.31C187.01 136.05 188.40 136.67 188.50 136.67C188.72 136.67 194.48 138.90 195.84 139.51C197.17 140.10 204.60 142.68 205.67 142.91C206.12 143.01 206.66 143.22 206.86 143.38C207.07 143.53 208.94 144.20 211.03 144.85C213.12 145.50 215.33 146.26 215.93 146.52C216.53 146.78 217.33 147.00 217.70 147.00C218.07 147.00 218.66 147.15 219.00 147.33C219.34 147.51 221.39 148.18 223.56 148.82C225.73 149.46 228.20 150.21 229.04 150.49C229.89 150.77 230.91 151.00 231.29 151.00C231.68 151.00 232.00 151.04 232.01 151.08C232.01 151.13 232.16 202.77 232.33 265.83C232.51 328.90 232.75 381.29 232.86 382.25C233.04 383.73 232.99 384.00 232.54 384.00C232.22 384.00 232.00 383.72 232.00 383.31ZM256.27 383.76C256.20 383.61 256.25 369.62 256.37 352.67C256.49 335.71 256.60 295.35 256.63 262.97C256.68 183.97 256.96 151.00 257.57 151.00C258.20 151.00 267.25 148.37 269.67 147.49C270.31 147.25 272.63 146.51 274.83 145.83C279.53 144.39 280.86 143.95 283.33 143.00C284.34 142.61 286.22 141.93 287.50 141.49C291.56 140.09 292.75 139.65 294.48 138.86C295.41 138.44 297.52 137.60 299.17 137.00C300.82 136.40 303.14 135.46 304.33 134.92C305.53 134.38 306.95 133.74 307.50 133.50C308.95 132.85 323.41 125.72 324.00 125.35C324.28 125.19 325.45 124.47 326.62 123.77C327.79 123.07 329.09 122.27 329.51 122.00C329.94 121.73 331.31 120.86 332.56 120.08C342.57 113.83 351.58 104.85 355.40 97.33C356.10 95.96 356.81 94.38 356.99 93.83C357.16 93.28 357.59 92.00 357.95 90.98C359.08 87.71 359.48 83.49 359.03 79.42C358.81 77.45 358.49 75.38 358.33 74.83C356.80 69.85 355.02 65.45 353.92 63.90C353.56 63.38 352.89 62.26 352.44 61.40C349.67 56.15 338.11 43.57 329.53 36.49C323.59 31.59 311.86 22.94 308.29 20.83C307.98 20.65 306.25 19.51 304.45 18.30C302.64 17.09 299.85 15.29 298.24 14.30C296.63 13.31 294.90 12.24 294.40 11.93C293.91 11.61 292.82 10.97 292.00 10.51C291.18 10.04 290.28 9.52 290.00 9.34C288.91 8.63 280.99 4.00 278.08 2.36C274.93 0.59 274.40 -0.23 276.63 0.11C277.29 0.22 281.28 0.46 285.50 0.65C294.48 1.06 300.97 1.52 307.67 2.22C310.32 2.49 314.00 2.85 315.83 3.01C317.67 3.17 319.77 3.46 320.50 3.64C321.23 3.83 322.48 3.99 323.26 3.99C324.05 4.00 325.63 4.21 326.76 4.47C327.90 4.74 329.88 5.11 331.17 5.31C332.45 5.51 336.05 6.13 339.17 6.70C342.28 7.26 345.51 7.84 346.33 7.98C347.77 8.23 350.05 8.76 352.17 9.33C352.72 9.48 354.67 9.93 356.50 10.33C358.33 10.73 360.61 11.27 361.55 11.53C362.50 11.79 363.57 12.00 363.93 12.00C364.29 12.00 365.02 12.22 365.55 12.50C366.07 12.77 366.88 13.00 367.35 13.00C367.82 13.00 368.34 13.13 368.52 13.28C368.69 13.43 369.88 13.82 371.17 14.14C372.45 14.46 373.88 14.84 374.33 14.99C374.79 15.14 375.84 15.44 376.67 15.66C377.49 15.89 378.69 16.26 379.33 16.49C381.71 17.34 382.92 17.74 386.50 18.90C388.52 19.55 392.22 20.88 394.73 21.87C397.24 22.86 399.39 23.67 399.51 23.67C399.80 23.67 410.04 27.98 410.67 28.36C410.94 28.53 411.39 28.76 411.67 28.87C412.15 29.06 416.45 31.11 421.00 33.31C422.19 33.89 423.39 34.49 423.67 34.66C423.94 34.82 426.01 35.98 428.26 37.23C439.20 43.31 445.53 47.47 453.67 53.97C465.31 63.26 474.34 73.23 480.56 83.67C482.11 86.27 485.44 93.25 486.12 95.33C487.02 98.07 488.29 103.79 488.69 106.90C489.21 110.90 488.91 117.61 488.03 121.67C487.34 124.84 486.00 129.38 485.40 130.54C485.23 130.89 484.35 132.67 483.46 134.50C482.56 136.33 481.74 137.91 481.62 138.00C481.51 138.09 480.70 139.22 479.82 140.50C476.41 145.51 470.53 151.75 464.59 156.63C461.79 158.93 455.75 163.13 453.33 164.45C452.69 164.80 451.56 165.48 450.83 165.96C448.57 167.43 448.19 167.66 447.40 168.00C446.97 168.18 445.17 169.12 443.40 170.08C439.40 172.24 430.23 176.34 426.00 177.87C424.26 178.50 422.41 179.24 421.89 179.51C421.37 179.78 420.75 180.00 420.50 180.00C420.25 180.00 419.63 180.22 419.11 180.49C418.02 181.05 411.35 183.27 406.00 184.85C404.99 185.14 403.12 185.66 401.83 185.99C398.99 186.73 396.06 187.55 393.83 188.21C392.92 188.48 391.79 188.78 391.33 188.88C390.88 188.97 388.93 189.42 387.00 189.87C380.41 191.41 380.88 191.30 375.50 192.46C369.74 193.70 368.12 194.01 367.39 194.00C366.17 194.00 365.46 194.51 360.33 199.10C357.68 201.49 354.38 204.42 353.02 205.63C351.66 206.84 348.22 209.93 345.39 212.50C342.55 215.07 338.91 218.33 337.30 219.75C333.44 223.14 316.13 240.42 313.16 243.85C309.82 247.70 308.18 249.66 307.11 251.06C306.59 251.73 305.03 253.76 303.64 255.56C299.06 261.49 294.91 268.19 291.61 275.00C288.65 281.10 287.40 283.84 287.01 285.08C286.80 285.76 286.48 286.41 286.31 286.52C286.14 286.62 286.00 286.95 286.00 287.25C286.00 287.55 285.69 288.43 285.31 289.21C284.49 290.91 281.94 298.17 279.64 305.33C278.73 308.18 277.83 310.95 277.63 311.50C277.44 312.05 277.15 312.95 276.99 313.50C275.59 318.38 272.86 327.59 272.30 329.33C271.57 331.58 270.46 335.64 270.03 337.67C269.90 338.31 269.61 339.16 269.39 339.56C269.18 339.96 269.00 340.59 269.00 340.97C269.00 341.34 268.79 342.14 268.53 342.74C268.27 343.34 267.91 344.43 267.71 345.17C266.11 351.22 265.61 353.01 264.31 357.17C263.52 359.73 261.44 367.15 261.00 369.00C260.85 369.64 260.47 370.92 260.16 371.83C259.24 374.58 257.29 381.42 257.10 382.59C256.93 383.65 256.49 384.26 256.27 383.76Z',LOGOW=489,LOGOH=384;
// mass (kg), centre of gravity (mm from the nose), pitch inertia (about the wing axis) and yaw inertia (about the axis normal
// to the wings) about it, kg m^2, with mair kg of air in the two tanks together
function massProps(mair){
  let m=mair*1000,mx=m*AIRX;for(const p of PARTS){m+=p.mass;mx+=p.mass*p.x}
  const cg=mx/m,ma=mair*1000,lx=(AIRX-cg)*(AIRX-cg)+TANKLEN*TANKLEN/20;let I=ma*lx;
  for(const p of PARTS){const ax=(p.x-cg)*(p.x-cg)+(p.len||0)*(p.len||0)/12,ry=p.ry||0;I+=p.mass*(ax+ry*ry)}
  // the full diagonal tensor in the body frame (x along the fuselage, y toward the right wing, z completing the set), about
  // the CG. ry is a part's offset on each of the two X-layout axes (motors at 100, 100 mm: 142 mm out), so it counts on both
  // of the axes across the body; rz is its sideways offset; RAD gives each part's own spread about the fuselage axis.
  let Ix=ma*(PODZ*PODZ+27.5*27.5/2),Iz=ma*(lx+PODZ*PODZ);
  for(const p of PARTS){const ax=(p.x-cg)*(p.x-cg)+(p.len||0)*(p.len||0)/12,ry=p.ry||0,rz=p.rz||0,rr=RAD[p.id]||0;
   Ix+=p.mass*(2*ry*ry+rz*rz+rr*rr);Iz+=p.mass*(ax+ry*ry+rz*rz)}
  // Iyaw is kept for the pages that read it; it is the same axis as Izz
  return{m:m/1000,cg,Iyy:I*1e-9,Izz:Iz*1e-9,Iyaw:Iz*1e-9,Ixx:Ix*1e-9}}
// radius of gyration of each part about its own axis along the fuselage, mm (estimates: shells as thin walls, solid parts as
// cylinders, the wing panel as its 116 mm span spread, props as rods of 178 mm)
const RAD={shell:47.5,nose:30,tail:30,batt:22,chassis:30,ring:47,podL:30,podR:30,tankL:23,tankR:23,regL:18,regR:18,wing:34,prop:51,motor:14,pitot:2};

function build(T,o){
o=o||{};const lite=!!o.lite,PI=Math.PI;
const LC=h=>new T.Color(h).convertSRGBToLinear();
// ---------- textures drawn once ----------
const tex=(w,h,draw,rx,ry)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;
  if(rx){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry)}t.anisotropy=4;return t};
const twill=(rx,ry)=>tex(64,64,g=>{g.fillStyle='#1b1f25';g.fillRect(0,0,64,64);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){const k=(x+y)%4;g.fillStyle=k<2?'#2b313a':'#15181d';g.fillRect(x*8,y*8,8,8);
   g.fillStyle=k<2?'rgba(255,255,255,.07)':'rgba(0,0,0,.25)';if(k<2)g.fillRect(x*8,y*8,8,2);else g.fillRect(x*8,y*8,2,8)}},rx,ry);
// ---------- materials ----------
const std=(c,r,m,x)=>new T.MeshStandardMaterial(Object.assign({color:LC(c),roughness:r,metalness:m},x||{}));
const phy=(c,r,m,x)=>new T.MeshPhysicalMaterial(Object.assign({color:LC(c),roughness:r,metalness:m},x||{}));
const M={
 paint:phy(o.shell||0x1a66d6,.3,.25,{clearcoat:1,clearcoatRoughness:.08}),
 carbon:phy(0xffffff,.42,.2,{clearcoat:.7,clearcoatRoughness:.22,map:twill(10,10)}),
 carbonS:phy(0xffffff,.42,.2,{clearcoat:.7,clearcoatRoughness:.22,map:twill(3,3)}),
 wrap:phy(0xffffff,.36,.25,{clearcoat:1,clearcoatRoughness:.12,map:twill(26,18)}),
 alu:std(0xc3ccd6,.3,1),aluD:std(0x6f7b88,.38,1),steel:std(0xe2e7ec,.2,1),
 anod:std(0x14181d,.36,.9),copper:std(0xc27a45,.35,1),gold:std(0xd2b168,.3,1),
 pcb:std(0x0c2440,.55,.1),chip:std(0x0b0d10,.5,.2),plastic:std(0x0e1114,.6,0),tpu:std(0x1d232a,.9,0),
 white:phy(0xeef2f6,.35,0,{clearcoat:.6,clearcoatRoughness:.2}),cream:std(0xd8d3c6,.6,0),shrink:std(0x161b21,.5,0),
 lens:phy(0x05070a,.04,.1,{clearcoat:1,clearcoatRoughness:.02}),wire:std(0x12161b,.7,0),
 air:new T.MeshStandardMaterial({color:LC(0x8fd0ff),emissive:LC(0x3f9cf0),emissiveIntensity:.7,roughness:.3,metalness:0,transparent:true,opacity:.7,depthWrite:false}),
 glow:new T.MeshStandardMaterial({color:LC(0x8fd0ff),emissive:LC(0x4aa6ff),emissiveIntensity:1.4,roughness:.3,metalness:0}),
 ghost:phy(o.shell||0x1a66d6,.2,.1,{transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.1}),
 tankGhost:phy(0x8a99aa,.3,.4,{transparent:true,opacity:.3,depthWrite:false}),
 blur:new T.MeshBasicMaterial({map:tex(128,128,g=>{const r=g.createRadialGradient(64,64,6,64,64,64);r.addColorStop(0,'rgba(255,255,255,0)');r.addColorStop(.25,'rgba(210,228,246,.20)');r.addColorStop(.8,'rgba(210,228,246,.30)');r.addColorStop(.97,'rgba(235,244,255,.42)');r.addColorStop(1,'rgba(235,244,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128)}),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
};
M.airL=M.air.clone();M.airR=M.air.clone();
// ---------- geometry helpers ----------
const lathe=(pts,seg=48)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2);   // [radius, station]
const cx=(r,len,seg=32)=>new T.CylinderGeometry(r,r,len,seg).rotateZ(PI/2);
const cy=(r,len,seg=24)=>new T.CylinderGeometry(r,r,len,seg);
const cz=(r,len,seg=24)=>new T.CylinderGeometry(r,r,len,seg).rotateX(PI/2);
const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
const mkGeo=(pos,idx,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g};
// make the first triangle face away from (cx0,cy0,cz0); a loft keeps one winding, so this fixes all of it
const outward=(pos,idx,c)=>{const a=idx[0]*3,b=idx[1]*3,d=idx[2]*3,ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[d]-pos[a],vy=pos[d+1]-pos[a+1],vz=pos[d+2]-pos[a+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(nx*(pos[a]-c[0])+ny*(pos[a+1]-c[1])+nz*(pos[a+2]-c[2])<0)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}};
// a cylinder wall of thickness t between stations x0 and x1 and angles a0..a1 (from +y toward +z), closed on every face
const shellGeo=(x0,x1,R,t,a0,a1,seg=40)=>{const pos=[],idx=[];
  const ring=(x,r)=>{for(let j=0;j<=seg;j++){const a=a0+(a1-a0)*j/seg;pos.push(x,r*Math.cos(a),r*Math.sin(a))}};
  const strip=(xa,ra,xb,rb,flip)=>{const b=pos.length/3;ring(xa,ra);ring(xb,rb);for(let j=0;j<seg;j++){const A=b+j,B=b+seg+1+j,C=A+1,D=B+1;flip?idx.push(A,B,C,C,B,D):idx.push(A,C,B,C,D,B)}};
  strip(x0,R,x1,R,false);strip(x0,R-t,x1,R-t,true);strip(x0,R,x0,R-t,true);strip(x1,R-t,x1,R,true);
  if(a1-a0<2*PI-1e-3)for(const[a,s]of[[a0,1],[a1,-1]]){const b=pos.length/3,c=Math.cos(a),n=Math.sin(a);
    pos.push(x0,R*c,R*n,x1,R*c,R*n,x1,(R-t)*c,(R-t)*n,x0,(R-t)*c,(R-t)*n);s>0?idx.push(b,b+1,b+3,b+1,b+2,b+3):idx.push(b,b+3,b+1,b+1,b+3,b+2)}
  return mkGeo(pos,idx)};
// NACA four-digit symmetric half-thickness, closed trailing edge
const naca=(x,t)=>5*t*(0.2969*Math.sqrt(x)-0.126*x-0.3516*x*x+0.2843*x*x*x-0.1036*x*x*x*x);
// one wing panel from the root at z0 to the tip at z1, stations relative to the quarter-chord line
const wingGeo=(z0,z1,chord,t)=>{const K=12,NS=14,pos=[],idx=[],uv=[],N=2*K;
  for(let s=0;s<=NS;s++){const u=s/NS,f=u<0.88?1:Math.sqrt(1-Math.pow((u-0.88)/0.12,2)*0.93),c=chord*f,z=z0+(z1-z0)*u;
    for(let i=0;i<N;i++){const up=i<=K,k=up?i:N-i,xi=0.5*(1-Math.cos(PI*k/K));pos.push((xi-0.25)*c,(up?1:-1)*naca(xi,t)*c,z);uv.push(i/N*2,u*3)}}
  for(let s=0;s<NS;s++)for(let i=0;i<N;i++){const a=s*N+i,b=s*N+(i+1)%N,c=a+N,d=b+N;idx.push(a,b,c,b,d,c)}
  outward(pos,idx,[0,0,(z0+z1)/2]);
  for(const s of[0,NS]){const b=pos.length/3;pos.push(0.15*chord*(s?0.3:1),0,s?z1:z0);uv.push(0,0);const st=idx.length;
    for(let i=0;i<N;i++)idx.push(b,s*N+i,s*N+(i+1)%N);const sub=idx.slice(st);outward(pos,sub,[0,0,(z0+z1)/2]);for(let i=0;i<sub.length;i++)idx[st+i]=sub[i]}
  return mkGeo(pos,idx,uv)};
// one propeller blade along +y: chord and pitch angle vary with radius; dir mirrors the pitch for the opposite hand
const bladeGeo=dir=>{const NS=16,K=10,pos=[],idx=[],pitch=190.5;
  for(let s=0;s<=NS;s++){const r=7+82*s/NS,q=r/89,c=3.5+15*Math.pow(Math.sin(PI*Math.pow(q,0.8)),0.6)*(1-0.25*q),th=Math.max(0.5,0.12*c*(1.4-q)),be=Math.min(1.05,Math.atan(pitch/(2*PI*r)));
    for(let i=0;i<K;i++){const a=2*PI*i/K,xi=0.5*Math.cos(a)*c,et=0.5*Math.sin(a)*th*(Math.sin(a)>0?1.35:0.65);
      pos.push(-(xi*Math.sin(be)+et*Math.cos(be)),r,dir*(xi*Math.cos(be)-et*Math.sin(be)))}}
  for(let s=0;s<NS;s++)for(let i=0;i<K;i++){const a=s*K+i,b=s*K+(i+1)%K,c=a+K,d=b+K;idx.push(a,b,c,b,d,c)}
  outward(pos,idx,[0,7,0]);const b=pos.length/3;pos.push(0,89.6,0);const st=idx.length;for(let i=0;i<K;i++)idx.push(b,NS*K+i,NS*K+(i+1)%K);
  const sub=idx.slice(st);outward(pos,sub,[0,60,0]);for(let i=0;i<sub.length;i++)idx[st+i]=sub[i];
  return mkGeo(pos,idx)};
// a bulkhead: disc with a centre hole and a ring of lightening holes, 2 mm thick from the mesh origin toward +x
const frame=(R,n,hr,hd,centre)=>{const s=new T.Shape();s.absarc(0,0,R,0,2*PI,false);
  if(centre){const h=new T.Path();h.absarc(0,0,centre,0,2*PI,true);s.holes.push(h)}
  for(let i=0;i<n;i++){const a=i/n*2*PI+PI/n,h=new T.Path();h.absarc(hd*Math.cos(a),hd*Math.sin(a),hr,0,2*PI,true);s.holes.push(h)}
  return new T.ExtrudeGeometry(s,{depth:2,bevelEnabled:false,curveSegments:20}).rotateY(PI/2)};
const rbox=(len,h,w,r)=>{const s=new T.Shape(),a=w/2,b=h/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.absarc(a-r,-b+r,r,-PI/2,0,false);s.lineTo(a,b-r);s.absarc(a-r,b-r,r,0,PI/2,false);
  s.lineTo(-a+r,b);s.absarc(-a+r,b-r,r,PI/2,PI,false);s.lineTo(-a,-b+r);s.absarc(-a+r,-b+r,r,PI,1.5*PI,false);
  return new T.ExtrudeGeometry(s,{depth:len,bevelEnabled:false,curveSegments:6}).rotateY(PI/2).translate(-len/2,0,0)};
const tube=(pts,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],p[2]))),Math.max(8,pts.length*6),r,8,false);

// ---------- assembly ----------
const rootG=new T.Group(),comps=[],byId={},pick=[],flow=[],xr=[],decals=[];let cur=null;
const comp=id=>{cur={id,p:PARTS.find(q=>q.id===id),items:[],meshes:[],anchor:new T.Vector3(),apos:new T.Vector3(),ai:-1,ord:0};comps.push(cur);byId[id]=cur;return cur};
// one movable piece of a component; (ex,ey,ez) is where it goes in the exploded view
const item=(ex=0,ey=0,ez=0)=>{const g=new T.Group();g.userData.ex=new T.Vector3(ex,ey,ez);rootG.add(g);cur.items.push(g);cur.g=g;return g};
const add=(geo,m,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.userData.m0=m;o.userData.comp=cur;o.castShadow=true;o.receiveShadow=true;cur.g.add(o);cur.meshes.push(o);pick.push(o);return o};
const ARM=[0,1,2,3].map(k=>{const a=PI/4+k*PI/2;return{a,c:Math.cos(a),s:Math.sin(a)}});
const ogive=(R,x0,n=18)=>{const p=[];for(let i=0;i<=n;i++){const t=i/n;p.push([R*Math.sqrt(1-(1-t)*(1-t)),x0+(70-x0)*t])}return p};
const tailR=x=>47.5-(x-430)/110*34.5;

// outer skin
comp('nose');item(-85);{const out=ogive(47.5,0),inn=ogive(46.3,1.2).reverse();xr.push(add(lathe(out.concat(inn),56),M.paint));cur.anchor.set(30,34,0)}
comp('shell');
item(0,112,0);xr.push(add(shellGeo(70,430,47.5,1,-PI/2,PI/2,36),M.paint));
item(0,-112,0);xr.push(add(shellGeo(70,430,47.5,1,PI/2,1.5*PI,36),M.paint));cur.anchor.set(330,-47.5,0);
if(!lite){ // the mark, white on the paint, on both flanks of the lower shell half between the nose and the rotor ring; it reads upright with the nose up
 const lc=document.createElement('canvas'),LW=1024,LH=Math.round(LW*LOGOH/LOGOW);lc.width=LW;lc.height=LH;
 const g=lc.getContext('2d');g.scale(LW/LOGOW,LH/LOGOH);g.fillStyle='#ffffff';g.fill(new Path2D(LOGO),'evenodd');
 const lt=new T.CanvasTexture(lc);lt.encoding=T.sRGBEncoding;lt.anisotropy=8;
 const lm=new T.MeshStandardMaterial({map:lt,color:LC(0xf4f7fb),roughness:.32,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 // the mark and CRONUS along the body between the centre-of-gravity mark and the tail cone, on the belly and the back;
 // the name reads from tail to nose and the mark, at its tail end, stands upright when the drone does
 const WX0=278,WX1=426,WH=27,WL=WX1-WX0,wc=document.createElement('canvas');wc.height=256;wc.width=Math.round(256*WL/WH);
 const wt=new T.CanvasTexture(wc);wt.encoding=T.sRGBEncoding;wt.anisotropy=8;
 const word=()=>{const g=wc.getContext('2d'),F=236,tr=0.24*F,txt='CRONUS',W=wc.width,H=wc.height;g.clearRect(0,0,W,H);g.fillStyle='#ffffff';
  g.font=`600 ${F}px "Hanken Grotesk",Helvetica,Arial,sans-serif`;g.textBaseline='alphabetic';
  const ls=H*0.86/LOGOW,ll=LOGOH*ls,gap=H*0.34,ws=[...txt].map(c=>g.measureText(c).width),tw=ws.reduce((a,b)=>a+b,0)+tr*(txt.length-1),
   k=Math.min(1,(W*0.96-ll-gap)/tw),x0=(W-(ll+gap+tw*k))/2;
  g.save();g.translate(x0+ll/2,H/2);g.rotate(PI/2);g.scale(ls,ls);g.translate(-LOGOW/2,-LOGOH/2);g.fill(new Path2D(LOGO),'evenodd');g.restore();
  g.save();g.translate(x0+ll+gap,H/2+0.35*F*k);g.scale(k,k);let x=0;[...txt].forEach((c,i)=>{g.fillText(c,x,0);x+=ws[i]+tr});g.restore();wt.needsUpdate=true};
 word();if(document.fonts&&document.fonts.load)document.fonts.load('600 236px "Hanken Grotesk"').then(word).catch(()=>{});
 const wm=lm.clone();wm.map=wt;const wr=47.75,wda=WH/wr;
 for(const[ac,gi]of[[PI,1],[0,0]]){const pos=[],uv=[],idx=[],NV=16;
  // straight along the body, curved round it
  for(let i=0;i<=1;i++)for(let j=0;j<=NV;j++){const a=ac+(j/NV-0.5)*wda;pos.push(WX1-i*WL,wr*Math.cos(a),wr*Math.sin(a));uv.push(i,j/NV)}
  for(let j=0;j<NV;j++){const a=j,b=NV+1+j;idx.push(a,a+1,b,b,a+1,b+1)}
  // keep the faces pointing out of the shell
  const P=i=>new T.Vector3(pos[3*i],pos[3*i+1],pos[3*i+2]),n=new T.Vector3().crossVectors(P(idx[1]).sub(P(idx[0])),P(idx[2]).sub(P(idx[0]))),c0=P(idx[0]);c0.x=0;
  if(n.dot(c0)<0)for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}
  const dm=new T.Mesh(mkGeo(pos,idx,uv),wm);dm.renderOrder=1;cur.items[gi].add(dm);decals.push(dm)}}
comp('tail');item(188);xr.push(add(lathe([[46.5,430],[47.5,430],[14,536],[9,539.5],[0,541]],56),M.paint));cur.anchor.set(500,-25,0);
comp('wing');
for(const sg of[1,-1]){item(0,0,sg*215);const w=add(wingGeo(sg*108,sg*224,108,0.09),M.carbon,282,0,0);w.rotation.z=-2*PI/180}cur.anchor.set(300,0,-200);
comp('ring');item();add(lathe([[57,170.5],[58.5,172],[58.5,184],[57,185.5],[47.8,185.5],[47.8,170.5],[57,170.5]],64),M.alu);cur.anchor.set(178,-58.5,0);
comp('arms');for(const A of ARM){item(0,48*A.c,48*A.s);const m=add(new T.CylinderGeometry(5,5,78,20),M.carbonS,178,94*A.c,94*A.s);m.rotation.x=A.a}cur.anchor.set(178,94*ARM[3].c,94*ARM[3].s);
comp('mount');for(const A of ARM){item(22,88*A.c,88*A.s);add(cx(15,3,28),M.aluD,173.5,142*A.c,142*A.s);const m=add(new T.CylinderGeometry(7,7,18,20),M.aluD,178,134*A.c,134*A.s);m.rotation.x=A.a}cur.anchor.set(176,142*ARM[3].c,142*ARM[3].s);
comp('motor');for(const A of ARM){item(-30,88*A.c,88*A.s);const y=142*A.c,z=142*A.s;
  add(cx(14,5),M.alu,169.5,y,z);add(cx(11.5,9,24),M.copper,162.5,y,z);
  add(lathe([[5,153.5],[12.5,153.5],[14.5,155.5],[14.5,166],[13,166],[13,155],[5,155],[5,153.5]],32),M.anod,0,y,z);
  add(lathe([[14.6,157],[14.6,158.2]],32),M.alu,0,y,z);add(cx(2.5,12,12),M.steel,149,y,z);
  add(new T.CylinderGeometry(4.4,4.4,5,6).rotateZ(PI/2),M.alu,144.5,y,z)}cur.anchor.set(160,142*ARM[3].c,142*ARM[3].s);
const props=[];
comp('prop');ARM.forEach((A,k)=>{item(-85,88*A.c,88*A.s);const g=new T.Group(),d=k%2?1:-1;g.position.set(150,142*A.c,142*A.s);cur.g.add(g);
  const reg=(o,m)=>{o.userData.m0=m;o.userData.comp=cur;o.castShadow=true;cur.meshes.push(o);pick.push(o);g.add(o);return o};
  const hub=reg(new T.Mesh(cx(6.5,7,20),M.plastic),M.plastic),bg=bladeGeo(d),b1=reg(new T.Mesh(bg,M.plastic),M.plastic),b2=reg(new T.Mesh(bg,M.plastic),M.plastic);b2.rotation.x=PI;
  const disc=new T.Mesh(new T.CircleGeometry(89,48).rotateY(PI/2),M.blur);disc.visible=false;g.add(disc);
  props.push({g,d,disc,blades:[b1,b2],hub})});cur.anchor.set(150,142*ARM[3].c+60,142*ARM[3].s);
comp('legs');for(const A of ARM){item(188,36*A.c,36*A.s);const a=new T.Vector3(482,30*A.c,30*A.s),b=new T.Vector3(586,84*A.c,84*A.s),d=new T.Vector3().subVectors(b,a),L=d.length();
  const rod=add(new T.CylinderGeometry(2.5,2.5,L,12),M.carbonS);rod.position.copy(a).addScaledVector(d,.5);rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
  const so=add(new T.CylinderGeometry(4.5,4.5,14,14),M.aluD);so.position.copy(a).addScaledVector(d,.07);so.quaternion.copy(rod.quaternion);
  add(new T.SphereGeometry(6.5,18,12),M.tpu,587.5,85.5*A.c,85.5*A.s);
  {const sh=new T.Shape();sh.moveTo(432,46.9);sh.lineTo(536,14.3);sh.lineTo(586,96);sh.lineTo(546,108);sh.lineTo(432,46.9);const f=add(new T.ExtrudeGeometry(sh,{depth:1.2,bevelEnabled:false}).translate(0,0,-0.6),M.carbonS);f.rotation.x=A.a}}cur.anchor.set(560,71*ARM[2].c,71*ARM[2].s);

let setNozzle=()=>{},air=null,plume=null,fast=null,airs=[],flows=[[],[]],plumes=[];
if(o.solid){comp('solid');cur.p={name:'Solid motor'};item();add(cx(14.5,80),M.shrink,505);add(lathe([[14.5,545],[9,545],[5,538],[9,549],[14.5,549]],24),M.anod)}
if(!lite){
// avionics bay
comp('pitot');item(-112);add(cx(1.4,38,12),M.steel,-15);add(lathe([[1.4,-2],[3.4,1],[3.4,6],[1.4,6]],16),M.steel);cur.anchor.set(-20,0,0);
comp('cam');item(-62);add(box(16,19,19),M.chip,30,-21,0);{const b=add(new T.CylinderGeometry(7,7,13,24),M.anod,19,-31,0);b.rotation.z=-PI/3;const l=add(new T.CylinderGeometry(5.4,5.4,1.2,24),M.lens,13.6,-34.1,0);l.rotation.z=-PI/3}cur.anchor.set(18,-33,0);
comp('gnss');item(-46,52,0);add(box(25,1.6,25),M.pcb,40,23,0);add(box(18,4,18),M.cream,40,25.8,0);add(box(8,2,8),M.alu,40,21.2,5);cur.anchor.set(40,28,0);
comp('fc');item(-28);add(box(1.6,30.5,30.5),M.pcb,50);add(box(1.2,7,7),M.chip,48.6,2,-3);add(box(1,3,3),M.chip,48.7,-8,6);add(box(3.2,3.2,9),M.alu,48.2,-13.5,0);
 for(const[y,z]of[[1,1],[1,-1],[-1,1],[-1,-1]])add(cx(1.6,9.4,10),M.gold,55.5,12.7*y,12.7*z);cur.anchor.set(50,15,8);
comp('pdb');item(-13);add(box(1.6,36,36),M.pcb,61);for(const[y,z]of[[1,1],[1,-1],[-1,1],[-1,-1]])add(box(.5,6,4),M.gold,60,14*y,15*z);add(box(2,10,5),M.copper,59.6,0,0);add(cz(3.5,10,16),M.chip,57,-11,0);cur.anchor.set(61,-18,10);
comp('chassis');item();add(frame(45.5,6,8.5,29,11),M.carbonS,68);add(frame(45.5,6,8.5,29,11),M.carbonS,166);add(box(96,2,44),M.carbonS,118,-20,0);
 for(const z of[20,-20])add(cx(2.2,96,12),M.carbonS,118,30,z);cur.anchor.set(100,31,20);
 item(112);add(frame(33.5,4,5.5,23,12.5),M.carbonS,470);
comp('batt');item(0,0,96);add(rbox(82,36,40,4),M.shrink,118,-1,0);add(box(22,37.2,41.2),M.tpu,118,-1,0);
 {const lab=new T.MeshStandardMaterial({map:tex(256,96,g=>{g.fillStyle='#e9eef4';g.fillRect(0,0,256,96);g.fillStyle='#0a2a4d';g.font='600 34px Helvetica,Arial,sans-serif';g.fillText('6S  1400 mAh',16,44);g.font='500 22px Helvetica,Arial,sans-serif';g.fillText('22.2 V   31.1 Wh',16,78)}),roughness:.6,metalness:0});
  add(new T.PlaneGeometry(26,9.75),lab,144,-1,20.12)}
 cur.anchor.set(118,-1,20);
comp('lead');item(-4,0,52);for(const z of[5,-5])add(cx(1.7,13,10),M.wire,70.5,3,z);add(box(8,8,15),M.plastic,74,3,0);cur.anchor.set(72,7,0);
comp('rx');item(0,22,-78);add(box(20,3,12),M.pcb,142,18.6,0);add(box(6,1.6,6),M.alu,140,20.6,0);for(const z of[4,-4])add(tube([[152,19,z],[160,26,z*2.5],[172,34,z*4]],.6),M.wire);cur.anchor.set(142,20,0);
comp('esc');for(const A of ARM){item(40,48*A.c,48*A.s);const m=add(box(4,27,12),M.shrink,185,90*A.c,90*A.s);m.rotation.x=A.a;
  const f=add(box(1.2,14,9),M.chip,187.4,92*A.c,92*A.s);f.rotation.x=A.a;const c=add(new T.CylinderGeometry(3.2,3.2,9,14),M.chip,186,72*A.c,72*A.s);c.rotation.x=A.a+PI/2}cur.anchor.set(187,90*ARM[3].c,90*ARM[3].s);
comp('wires');item(82,0,0);
 for(const A of ARM)for(const q of[-2.4,0,2.4]){const m=add(new T.CylinderGeometry(.9,.9,26,6),M.wire,184,(115)*A.c-q*A.s,(115)*A.s+q*A.c);m.rotation.x=A.a}
 for(const z of[14,-14])add(cx(1.6,98,8),M.wire,117,-23,z);add(cx(.8,300,6),M.wire,300,45.6*Math.cos(1.75),45.6*Math.sin(1.75));cur.anchor.set(184,115*ARM[0].c,115*ARM[0].s);
// air system: two boosters, one in each pod. Each pod runs the same chain as the old single system, scaled to half the flow:
// tank, regulator with its transducer, ball valve and servo, feed line and nozzle. L is at z = +80 (left), R at z = -80
const PZ=80,podR=32,nozzles=[];
const pod=(pts,seg,sg)=>lathe(pts,seg).translate(0,0,sg*PZ);
const bottle=[];{const r=27.5,a=289.5,b=451.5;for(let i=0;i<=12;i++){const t=i/12*PI/2;bottle.push([r*Math.sin(t),a-r*Math.cos(t)])}for(let i=0;i<=12;i++){const t=i/12*PI/2;bottle.push([Math.max(8,r*Math.cos(t)),b+r*Math.sin(t)])}}
const podOut=[];for(let i=0;i<=14;i++){const t=i/14;podOut.push([podR*Math.sqrt(1-(1-t)*(1-t)),178+40*t])}podOut.push([podR,452],[podR-6,488],[9.5,505]);
[[1,'L',0],[-1,'R',1]].forEach(([sg,sd,k])=>{const Z=sg*PZ,fl=flows[k];
 // fairing, with a short pylon web to the fuselage; it lifts away first in the exploded view
 comp('pod'+sd);item(0,110,sg*150);{const inn=podOut.map(p=>[Math.max(0,p[0]-1.1),p[1]+0.6]).reverse();xr.push(add(pod(podOut.concat(inn),48,sg),M.paint));
  xr.push(add(box(200,5,14),M.paint,330,0,sg*(PZ-podR-3)));cur.anchor.set(300,podR,Z)}
 comp('tank'+sd);item(0,0,sg*70);{const tm=add(pod(bottle,48,sg),M.wrap);tm.userData.xr=M.tankGhost;xr.push(tm);add(pod([[27.8,365],[27.8,377]],48,sg),M.white);add(cx(8,9,20),M.alu,264,0,Z);
  const am=new T.Mesh(pod(bottle.map(p=>[Math.max(0,p[0]-3),p[1]]),32,sg),M['air'+sd]);am.visible=false;am.renderOrder=2;cur.g.add(am);airs.push(am);cur.anchor.set(330,-27.5,Z)}
 comp('reg'+sd);item(-70,0,sg*70);fl.push(add(new T.CylinderGeometry(10,10,8,6).rotateZ(PI/2),M.alu,251,0,Z),add(cx(14,24,36),M.alu,234,0,Z));
  add(cy(7,10,20),M.aluD,234,16,Z);add(cy(8.2,2.4,20),M.anod,234,22,Z);add(cy(4.5,5,6),M.steel,234,-16,Z);add(cy(3.6,9,14),M.steel,234,-23,Z);cur.anchor.set(234,-14,Z);
 comp('valve'+sd);item(-120,0,sg*70);fl.push(add(new T.CylinderGeometry(9,9,10,6).rotateZ(PI/2),M.steel,216,0,Z),add(new T.SphereGeometry(8,18,12),M.steel,207,0,Z));
  add(cy(2,7,10),M.steel,207,11,Z);add(box(14,2,5),M.anod,212,15,Z);add(box(18,9,9),M.plastic,207,22,Z+sg*0);add(cz(4,2,14),M.white,203,22,Z+sg*5.5);cur.anchor.set(207,26,Z);
 // regulated air runs back from the valve along the outboard side of the bottle to the nozzle
 comp('nozzle'+sd);item(130,0,sg*70);{const c=cur,g=cur.g;fl.push(add(tube([[200,0,Z],[192,0,Z+sg*6],[200,0,Z+sg*29],[300,0,Z+sg*29.5],[455,0,Z+sg*29.5],[478,0,Z+sg*18],[488,0,Z]],2.6),M.alu));
  nozzles.push({c,g,mesh:null,sg})}cur.anchor.set(500,-8,Z)});
setNozzle=mm=>{const rt=mm/2,re=rt*Math.sqrt(4.47),ro=Math.max(5.5,re+1.4);
 for(const n of nozzles){const geo=pod([[5,486],[5,492],[7.5,492],[7.5,495],[ro,495],[ro,507],[re,507],[rt,499],[rt,498],[3.2,492],[3.2,486],[5,486]],36,n.sg);
  if(n.mesh){n.mesh.geometry.dispose();n.mesh.geometry=geo}else{cur=n.c;cur.g=n.g;n.mesh=add(geo,M.alu);flows[n.sg<0?0:1].push(n.mesh)}}};setNozzle(o.throatMm||2.5);
air=airs[0];
// screws: one instanced mesh, each with its own way out
comp('fast');item();{const S=[],q=new T.Quaternion(),X=new T.Vector3(1,0,0);
  const sc=(x,y,z,dx,dy,dz,ex,ey,ez)=>S.push({p:new T.Vector3(x,y,z),d:new T.Vector3(dx,dy,dz).normalize(),e:new T.Vector3(ex,ey,ez)});
  for(const A of ARM)for(let i=0;i<4;i++){const a=i*PI/2+PI/4;sc(176.4,142*A.c+8*Math.cos(a),142*A.s+8*Math.sin(a),-1,0,0,22,88*A.c,88*A.s)}
  for(const[x,e]of[[66.6,0],[164.6,0],[468.6,112]])for(let i=0;i<4;i++){const a=i*PI/2;sc(x,40*Math.cos(a)*(x>400?.7:1),40*Math.sin(a)*(x>400?.7:1),1,0,0,e,0,0)}
  for(let i=0;i<4;i++){const a=i*PI/2;sc(178,59.5*Math.cos(a),59.5*Math.sin(a),0,-Math.cos(a),-Math.sin(a),0,0,0)}
  fast=new T.InstancedMesh(lathe([[0,-3],[2.75,-3],[2.75,0],[1.5,0],[1.5,8],[0,8]],10),M.steel,S.length);fast.userData.m0=M.steel;fast.userData.comp=cur;fast.castShadow=true;fast.userData.S=S;
  cur.g.add(fast);cur.meshes.push(fast);pick.push(fast);
  const mt=new T.Matrix4(),p=new T.Vector3(),one=new T.Vector3(1,1,1);
  fast.userData.place=e=>{for(let i=0;i<S.length;i++){const s=S[i];q.setFromUnitVectors(X,s.d);p.copy(s.p).addScaledVector(s.e,e).addScaledVector(s.d,-34*e);mt.compose(p,q,one);fast.setMatrixAt(i,mt)}fast.instanceMatrix.needsUpdate=true;fast.boundingSphere=null};
  fast.userData.place(0);fast.frustumCulled=false;cur.anchor.copy(S[14].p)}
// the cold jet: no flame, a faint condensation cone whose length follows the thrust
// streaks along the jet, moved downstream by the page while it flows; a cold jet shows as a faint condensation cone
const jt=tex(64,256,g=>{const d=g.createImageData(64,256);for(let y=0;y<256;y++){const ry=0.6+0.4*Math.abs(Math.sin(y*0.31)*Math.sin(y*0.073+1.3));
  for(let x=0;x<64;x++){const a=(0.55+0.45*Math.sin(x*0.59+Math.sin(y*0.05)*2))*ry,i=(y*64+x)*4;d.data[i]=d.data[i+1]=d.data[i+2]=255;d.data[i+3]=Math.round(255*a)}}g.putImageData(d,0,0)});
jt.wrapS=jt.wrapT=T.RepeatWrapping;jt.repeat.set(2,1.5);
for(const sg of[1,-1]){const p=new T.Mesh(new T.ConeGeometry(14,240,28,1,true).rotateZ(PI/2),new T.MeshBasicMaterial({color:LC(0xdcecff),map:jt.clone(),transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false}));p.material.map.needsUpdate=true;
 p.position.set(627,0,sg*PZ);p.visible=false;p.userData.sg=sg;rootG.add(p);plumes.push(p)}plume=plumes[0];
}
// exploded view: each piece moves along its own vector; pieces that travel furthest leave first and come home last
let exMax=1;for(const c of comps)for(const it of c.items)exMax=Math.max(exMax,it.userData.ex.length());
for(const c of comps)for(const it of c.items)it.userData.ord=1-it.userData.ex.length()/exMax;
const es=t=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
let eNow=-1;
const setExplode=e=>{if(Math.abs(e-eNow)<1e-4)return;eNow=e;
  for(const c of comps)for(const it of c.items){const k=es((e*1.35-0.35*it.userData.ord));it.position.copy(it.userData.ex).multiplyScalar(k)}
  // where each component's label points: its anchor, carried along with the piece it sits on
  for(const c of comps){const it=c.items[c.ai<0?c.items.length-1:c.ai];c.apos.copy(c.anchor).addScaledVector(it.userData.ex,es(e*1.35-0.35*it.userData.ord))}
  if(fast){const k=es(e),s=fast.userData.S[14];fast.userData.place(k);byId.fast.apos.copy(s.p).addScaledVector(s.e,k).addScaledVector(s.d,-34*k)}};
byId.legs.ai=2;if(byId.chassis)byId.chassis.ai=0;setExplode(0);
// materials: a highlighted component, the air path while it flows, the see-through skin, or the plain material
const hiC=new Map(),hi=m=>{let h=hiC.get(m);if(!h){h=m.clone();if(h.emissive){h.emissive=LC(0x2e8bff);h.emissiveIntensity=.55}hiC.set(m,h)}return h};
const look={xray:false,flow:false,hov:null,sel:null};
const flowOn=o2=>{const f=look.flow;if(!f)return false;if(f===true)return flows[0].includes(o2)||flows[1].includes(o2);return(f[0]&&flows[0].includes(o2))||(f[1]&&flows[1].includes(o2))};
const setLook=n=>{Object.assign(look,n);
  for(const o2 of pick){const c=o2.userData.comp,m0=o2.userData.m0;let m=m0;
   if(look.xray&&xr.includes(o2))m=o2.userData.xr||M.ghost;
   if(flowOn(o2))m=M.glow;
   if(c===look.hov||c===look.sel)m=hi(m===M.ghost?m0:m);
   if(o2.material!==m)o2.material=m}
  for(const a of airs)a.visible=look.xray;for(const d of decals)d.visible=!look.xray};
return{root:rootG,comps,byId,pick,props,plume,plumes,air,airs,M,setExplode,setNozzle,setLook,look,podZ:80,exploded:()=>eNow}}
const api={PARTS,massProps,build,LOGO,LOGOW,LOGOH};
if(typeof module!=='undefined')module.exports=api;else root.CronusModel=api;
})(this);
