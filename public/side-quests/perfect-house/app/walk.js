// walk.js: walk through the baked house. Plain ES module, only core three (import map: "three").
//
//   import {start} from './walk.js';
//   const w = await start({canvas, base:'', onProgress(0..1,label), onRoom(name,id), onReady(w), onStats({...})});
//
// House coordinates are feet: x west->east, y front->rear, z up. three: X=x, Y=z, Z=-y.
// Yaw is in radians, counter-clockwise seen from above, as in walk.json: 0 looks to the rear (+y), pi/2 west, pi to the front, -pi/2 east.
//
// How it is lit: colour = albedo * baked light (day and evening are both baked, uEve blends them) + reflections.
// Reflections come from one small probe per room, captured from the scene itself, blurred by roughness into an
// octahedral atlas and corrected for the box of the room, so windows line up with their reflection in the floor.
import * as THREE from 'three';

// ------------------------------------------------------------------ the plan (walk.json rooms[].rects wins if present)
const PLAN = {
  ground: { z: 0, rooms: {
    mbed: ['In-law bedroom 1', [0,0,14,16]], mbath: ['Bath', [14,0,24,9]], mclo: ['Closet', [14,9,24,16]], sit: ['Shared sitting room', [0,16,24,32]],
    sbed: ['In-law bedroom 2', [0,32,14,47]], sbath: ['Bath', [0,47,8,56]], sclo: ['Closet', [8,47,14,56]], storm: ['Storm room', [14,32,24,42]],
    glaun: ['Laundry + towels', [14,42,20,56]], rhall: ['Garden hall', [20,42,24,56]], lounge: ['Media lounge', [0,56,24,70]],
    stair: ['Stair', [24,24,40,28]], genkan: ['Genkan', [40,24,47,29]], living: ['Gathering room', [24,28,40,46], [40,29,47,46], [47,34,56,46]],
    powder: ['Powder room', [47,24,51,29]], shaft: ['Lift', [51,24,56,29]], mud: ['Mudroom', [47,29,56,34]], garage: ['Garage', [56,0,80,34]],
    pantry: ['Pantry', [64,34,74,41]], mech: ['Mechanical', [74,34,80,41]], kitchen: ['Kitchen', [56,41,80,54], [56,34,64,41]], dining: ['Dining', [56,54,80,70]] } },
  upper: { z: 11, rooms: {
    study: ['Study', [0,0,14,20]], av: ['AV + server room', [14,0,24,7]], laundry: ['Laundry', [14,7,24,15]], whall: ['Hall', [20,20,24,54], [14,15,24,20]],
    store: ['Family storage', [0,20,20,29]], his: ['His closet', [0,29,12,39]], arm: ['Armory', [12,29,20,39]], pbath: ['Soaking bath', [0,39,11,54]],
    hers: ['Her closet', [11,39,20,54]], pbed: ['Main bedroom', [0,54,24,70]], ustair: ['Stair', [24,24,40,28]], gallery: ['Gallery', [24,28,51,33], [51,29,56,33], [40,24,51,28]],
    ushaft: ['Lift', [51,24,56,29]], void: ['Gathering room', [24,33,56,46]], ehall: ['Hall', [56,7,60,64]], batha: ['Kids’ bath', [56,0,64,7]],
    bathb: ['Kids’ bath', [56,64,64,70]], movie: ['Movie room', [64,0,80,14], [60,10,64,14]], snack: ['Movie room closet', [60,7,64,10]],
    play: ['Playroom', [64,14,80,28], [60,14,64,17]], playc: ['Toy storage', [60,17,64,23]], linen: ['Linen', [60,23,64,28]], k1: ['Kid’s room 1', [64,28,80,42], [60,28,64,31]],
    k1c: ['Closet', [60,31,64,37]], sport: ['Sports gear', [60,37,64,42]], k2: ['Kid’s room 2', [64,42,80,56], [60,42,64,45]], k2c: ['Closet', [60,45,64,51]],
    kstore: ['Seasonal storage', [60,51,64,56]], k3: ['Kid’s room 3', [64,56,80,70], [60,56,64,59]], k3c: ['Closet', [60,59,64,64]] } } };
const YARD = [ // outdoor places, first hit wins; ids as in walk.json rooms with level "yard"
  ['oroom', 'Outdoor room', [24,46,56,73.5]], ['gym', 'Home gym', [-1,91,17,112]], ['fire', 'Fire lounge', [19,78,33.6,95]], ['bath', 'Garden bath', [-2,79,18,91]], ['pool', 'Pool', [33.6,80.5,82,99]],
  ['terrace', 'Terrace', [17,70,84,80.5]], ['lawn', 'Lawn', [82,70,112,120]], ['entry', 'Front court', [24,0,56,24]], ['gate', 'Front garden', [-12,-46,112,0]], ['yard', 'Garden', [-60,-90,170,160]] ];
// Spaces that are open to each other share a probe: child -> parent
// Open passages: probes a and b melt into each other within a few feet of the line (axis, at)
const OPEN = [['living', 'kitchen', 'x', 56], ['living', 'genkan', 'y', 29], ['gallery', 'whall', 'x', 24], ['gallery', 'ehall', 'x', 56], ['kitchen', 'dining', 'y', 54]];
// What each room and each 12 ft garden cell can see, by batch, found with a million rays per place through the finished house.
// Made by a script (vis.py); keys carry triangle counts, and where the house has changed the coarse table SEE is used instead.
const VIS = {keys:'art:00a,10o,202,404,50a,60a,704,80g,90s;bark:00kc,10bu,20qj,40y6,50be,60hq,706l,80b0,90d0,b0218,c0552,d012o;basket:0076,10yo,2014s,306q,401ni,50li,602hg,707s,80c6,90bs,c05c;bathtile:01c,11g,212,412,512,61c,812,912,c1k;black:001im,101uu,201hg,301aj,401m2,501hh,60xj,70n4,80x6,901hc,a025e,b05w,c01sa;blackmetal:202o,3050,50pc,6020,a03m0,a12,b02ug,c03zx;books:001o,102i,509u,70u,801i,9070;boucle:008u,202a6,508c,60li,803u,81m,90ae,911g,c0bc;boulder:b0dc,c017c;brass:00fz,10pv,20b7,401zx,50gl,60v0,80jo,907k,c02g;brick:a148,b114,c11g;cane:200;cedar:a0u8,a128,b08w,c0bo,c1k;ceilwood:514,616,718,81e,91g,c14;charcoal:0044,1016a,20eg,50ni,6092,612,70u,801he,90na,916,c03o;clay:0091,10l5,20pg,40q,50cf,60yf,7086,80cc,9015c,911g,c0xl;conc:112,2020,21o,318,414,512,612,b0ag,b1i,c0ti,c13m,d1u;cord:0068,20ag,40tm,60c6,7070,8050,904y;dark:007e,10xn,112,20ns,304s,40mb,50ja,60dm,7022,807k,909a,c0og,c1c,d014;ember:2044,50e,c0k;flame:20i,c01c;genkan:219,c0u,c1s;glass:00e,108,20s,406,506,60c,70s,80c,908,c0k;glow:00d2,10km,205q,302s,40pa,50am,60ko,702e,805s,90gs,a058,b065,c0bf;grassblade:b0yk,c02dk;gravel:b14,c1e;ipe:316,a02,a15u,b14,c01q,c110;knit:60r6;lacquer:00hg,101r8,20iq,30ig,401j6,5018k,60nk,7032,80tu,901bu,c0li;lawn:b11i,c122,d11e;leaf_fig:00jo,1068,20e0,50ko,60ji,80dc,905s;leaf_hedge:b0fu,c0241;leaf_olive:004u,101u,207s,4066,50i,604g,8020,b01ak,c0176;leaf_tree:001g,103i,203e,40b8,5060,604c,703k,907e,b0sc,c056a,d039s;leather:005g,10dq,2080,301t,40s,508l,60bc,908g,c0ak;linen:001xw,012,101v9,20fc,403e,50uo,6028m,70ap,80cu,90254,c0vs;mirror:001j,101j,2021,602i,80m,90m,c1k;mudcloth:1068,2068,4016,6046,703k,809c,90dc,c0ck;mulch:b18,c1m;oak:006sy,011s,1070f,208qw,21e,30og,40d27,411h,503py,51m,606ex,61i,704k0,805q7,81m,906q8,a0c,c03n8,c114;oakfloor:51c,61c,71c,81s,9110;oat:001lk,102ez,112,201v6,30u,40kw,50zj,60n1,706u,801cy,90py,9111,c03vb,c12;ochre:00kp,10fk,20dq,40bs,50fg,60ni,708n,80t0,90tm,9116,c0cg;pampas:00i,2010,40i,601i,b014,c026;pave:b152,c12i,d18;plaster:013g,114k,20c0,215k,311i,408w,412q,513y,6140,713m,8155,9161,c1g;pooltile:c11u;porcelain:00nr,1012k,20ri,6012a,80qa,90sm,c0c0;quartz:0048,018,1070,11a,204s,218,30u,40eu,41i,501o,51a,606m,612,703c,803y,903y,c0u;rattan:00q0,40io;rubber:30w4,512,c0u,c12;rug_diamond:0018,012,2010,212,6028,614,8018,812,90s,912;rug_jute:1038,116,20o,212,401o,412,50k,512,60w,612,801g,812,c01c,c12;rug_kilim:0018,012,102o,116,20g,212,40o,412,50w,512,60g,618,712,8014,81a,904,91c;sage:0018o,1034s,112,201jo,401c,50jz,60b8,70k4,801hw,81m,90tc,9116,c0c8;sagecab:00jx,1015r,201y,30zm,403hm,50uf,60ai,703h,80sm,813,90nc,911m;screen:001o,101o,202,502,60u,801o,c08;seam:a01f0,a1k;shade:00fp,10hc,20pk,40b0,50gw,60k4,70xc,80n4,90r4,c0nc;sheer:00u0,20hi,40c0,60ez,806o,90io;soil:0014,10k,20u,401y,5014,60u,70a,80k,90u,c0a;steel:007n,1012w,203g,30is,4018k,50sg,60e2,8078,9018,c0fo;stoneware:001fb,10xb,20rx,3020,403eg,50iu,60jh,704c,80d3,90ii,c0z4;terracotta:0017n,101np,20om,303i,401yt,50ey,60cv,703s,8012e,90og,9111,c0hy;tilewood:01e,11i,21g,414;walnut:001dj,102v3,11y,20ks,302g,401f4,50f9,60om,704p,80ly,90fc,c08y;water:c060,c14;zellige:00e,01y,10c,11y,418,60c,6112,81e,91e,c16',rooms:'mbed mbath mclo sit sbed sbath sclo storm games glaun rhall lounge stair genkan living powder shaft mud garage pantry mech kitchen dining study av laundry whall store his arm pbath hers pbed ustair gallery ushaft void ehall batha bathb movie snack play playc linen k1 k1c sport k2 k2c kstore k3 k3c',cells:[53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,-1,98,99,100,101,-1,102,103,104,105,106,-1,-1,107,108,109,-1,110,111,112,113,114,-1,-1,-1,115,116,-1,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,-1,-1,133,134,135,-1,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194],bits:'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cEkmGv1/F4i8Kcz8AAPAAPQHHBdgLwDeDZUKFAGBeC+DF8AmAAAoIAASkDwAAADEECAACAiAAAAAqQQGEA5cBkIAoIBACAIAjXwCCAABjHwAAAAAAAAAAEAIAAABgQgAAAAAAAACAAQAAhgwBAMQ5AAAGAQgOAIAEAgDAAAQBgKTBgwiCQRgwGAgAACgCAMAIAAAYBAAMAAwAMAAwAwAYAACAAAAwAACAAMAGAAAACAEAwDAAAAYAAA4AgAQAAMAAAAGAAAGAAAAAADAQCAAAKAIAgAgAABgAAAAAAAAwADADABgAAIAAADAAAAAAwAIAAI4MAQDEKwBAAgEIDADABCIAxAAGAYCmwYcIgkE4MBgIEAAuAgDADAKAHAQADAAMADAAEAMAGAIggICAMAQAgADABgAAhgQBAEQJAEACAQgEAEAAIgBEAAYAgKTAgwCCQRgQCAgQAA4CAEAEAgAMBAAMAAwAAAAQAQAIAgCAgAAQBACAAEAGAaCGDgEE7QkBQIIpTAwAQgDjAEYMJkCCpcHbCJJJeBBJmBFEr0dA4g4ioT9EAAwADAAAABADhAgCZMKAgAAEQIAAwwKN5k7SmAV3D5FCAD/FAQIjYq1BJwU2wOTkm/8hmMSZAGSWCS3LX8RrMyn/PwgGwAAwDwNdGoiAJgjmU8QCwlJKZ8EkCIXm7t+YhfePEUMAP8U5grrCrcUnnbbJdeSb/6HbxpgA/odJrutfxfszaf8/igTAADQTA3cbisEniOZSxkIAU0pjxbRJgGSGAgAENQkAAgApRQBAKgCBQAYMIsBgpIh7AJJAGAAMgQEMi1vEIyIgpy+AAIAABAMDEAGIgAKA5ELEAAAASAHAJAA//////////////////////////////////////////////////////////////////////////////////////////+LkP8uAxP8PBX8Bv8eIyr7CuMSenKfAceWp9zWTwHkI3xcI/itf5L9By+8fgwQzgRPAD0BPqvgDieR25AAOSUg/oDxBomAKCADAHA4gMAEzBAiAMAIgwJAAIgAhRCE1EQCAOAASBgigI0XgsAEBCRcDABOAAAAAwAfA4AIAYGIAAAgIASIgAEGA4IYMAOA9CQBMAKsMiEBOAEBADAAmQBClwfMAgkAYBBmHAEQrU0BKAKIjH4MAA4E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'};
const ZONES = ['g_w1', 'g_w2', 'g_c', 'g_e1', 'g_e2', 'u_w1', 'u_w2', 'u_c', 'u_e1', 'u_e2', 'ext', 'y_front', 'y_rear', 'y_far'];
const SHARED = { void: 'living', stair: 'living', ustair: 'gallery' };
const SUN = new THREE.Vector3(-.60, .68, .42).normalize();
const EYE = 5.4, RAD = .72, SPEED = 6.5, STEP = 1.1, HEAD = 5.9;
function dropCopy() { this.array = null; }     // after upload; kept out here so that no closure holds on to the downloaded file
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const D2R = Math.PI / 180, wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

// ------------------------------------------------------------------ shaders
const A = { cw: 192, ch: 128, cols: 10, rows: 7 };               // probe atlas: cells of 192x128 texels
const LEVELS = [[0,0,128,.05], [128,0,64,.22], [128,64,32,.45], [160,64,16,.75], [160,80,16,1]];   // x,y,size,roughness inside a cell
const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;
#define PI 3.14159265
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vnoise(p); p = mat2(1.6,1.2,-1.2,1.6)*p+7.1; a *= .5; } return s; }
// The baked light is capped per colour channel. Close to a lamp red runs into the cap first, then green, and white walls turn green and blue.
// Where red sits at the cap, rebuild red and green from blue: k = red and green over blue of that light.
vec3 uncap(vec3 L, float cap, vec2 k){ return mix(L, max(L, vec3(L.b*k.x, L.b*k.y, 0.)), smoothstep(.80,.97,L.r/cap)); }
vec3 uncapDay(vec3 L, float cap){ return uncap(L, cap, mix(vec2(3.3,2.0), vec2(1.4,1.23), smoothstep(.35,.75,L.b/cap))); }   // lamps low in blue, sun high
vec3 uncapEve(vec3 L, float cap){ return uncap(L, cap, vec2(3.5,2.05)); }
vec2 octE(vec3 d){ d /= abs(d.x)+abs(d.y)+abs(d.z); vec2 p = d.y >= 0. ? d.xz : (1.-abs(d.zx))*vec2(d.x>=0.?1.:-1., d.z>=0.?1.:-1.); return p*.5+.5; }
vec3 octD(vec2 u){ u = u*2.-1.; vec3 d = vec3(u.x, 1.-abs(u.x)-abs(u.y), u.y); if(d.y < 0.) d.xz = (1.-abs(d.zx))*vec2(d.x>=0.?1.:-1., d.z>=0.?1.:-1.); return normalize(d); }
`;
// filmic tone curve: AgX with a slightly crisper, warmer look, so plaster stays warm white and windows roll off softly
const TONE = /* glsl */`
uniform vec3 uExp; uniform float uCap, uPull, uGam;
vec3 tone(vec3 c){
  c = max(c*uExp, 1e-6); c /= 1.+uPull*lum(c);                             // from inside, hold back the bright garden a little, as eyes do
  const mat3 M = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  const mat3 I = mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  vec3 x = clamp((log2(M*c)+12.47393)/16.5, 0., 1.), x2 = x*x, x4 = x2*x2;
  x = 15.5*x4*x2 - 40.14*x4*x + 31.96*x4 - 6.868*x2*x + .4298*x2 + .1191*x - .00232;
  x = pow(max(x, 0.), vec3(uGam)); float l = lum(x); x = l + (x-l)*1.27;
  return clamp(I*x*1.07, 0., 1.);
}
vec4 show(vec3 c, float a){
  if(uCap > .5) return vec4(min(c, vec3(40.)), a);
  float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));   // a breath of dither, no bands on walls
  return vec4(tone(c)+(n-.5)/255., a);
}
`;
const SKY = /* glsl */`
uniform sampler2D uCloud; uniform vec3 uSun; uniform float uEve, uTime, uSkyDay, uSkyEve;
vec3 sky(vec3 d, float stars){
  float e = asin(clamp(d.y,-1.,1.)), h = max(e, 0.), az = atan(d.z, d.x);
  vec3 c = vec3(0), cl = texture(uCloud, vec2(az/6.2831853+.5+uTime*.00012, sqrt(h/1.5707963))).rgb;
  float sd = max(dot(d, uSun), 0.);
  if(uEve < 1.){
    vec3 z = vec3(.12,.36,.78), m = vec3(.26,.58,1.02), hz = vec3(.80,.97,1.10);
    vec3 s = mix(hz, m, smoothstep(-.02,.30,h)); s = mix(s, z, smoothstep(.18,1.2,h));
    s += vec3(1.,.86,.62)*(.10*pow(sd,4.)+.30*pow(sd,28.));
    vec3 lit = mix(vec3(.80,.92,1.05), vec3(1.62,1.66,1.66), cl.g) + vec3(1.,.85,.6)*.7*pow(sd,10.);
    s = mix(s, lit, cl.r*.84); s = mix(s, vec3(1.0,1.02,1.08), cl.b*.20);
    s += vec3(1.,.93,.8)*(smoothstep(.99962,.99988,sd)*60.+2.2*pow(sd,900.));
    c += s*uSkyDay*(1.-uEve);
  }
  if(uEve > 0.){
    float w = .5+.5*dot(normalize(d.xz+1e-5), normalize(vec2(-.92,.30)));             // west glow after sunset
    vec3 s = mix(vec3(.24,.30,.52), vec3(.045,.075,.20), smoothstep(.0,.9,h));
    s += vec3(1.,.42,.16)*pow(w,3.2)*exp(-h*7.)*1.25 + vec3(.95,.34,.34)*pow(w,2.)*exp(-h*3.4)*.38;
    s += vec3(.20,.11,.20)*exp(-h*5.)*(1.-w);
    vec3 lit = mix(vec3(.10,.11,.20), vec3(1.0,.45,.30)*(.25+.9*pow(w,2.5)), clamp(1.3-h*1.4,0.,1.));
    s = mix(s, lit*.8, cl.r*.62); s = mix(s, vec3(.95,.45,.36)*(.2+.7*w), cl.b*.22);
    if(stars > 0.){ vec2 q = octE(d)*160.; vec2 i = floor(q); float r = hash(i+3.); if(r > .955){ vec2 o = vec2(hash(i+11.),hash(i+17.))*.7+.15; float t = length(d-octD((i+o)/160.));
      s += vec3(.9,.95,1.)*smoothstep(.0017,.0003,t)*(.35+1.6*hash(i+29.))*smoothstep(.22,.9,h)*(1.-cl.r)*(.8+.2*sin(uTime*2.+r*900.)); } }
    c += s*uSkyEve*uEve;
  }
  // far country: two soft lines of trees under the haze
  float a1 = az*57.29578, t1 = 1.0+1.3*vnoise(vec2(a1*.10,3.))+.55*vnoise(vec2(a1*.9,7.))+.22*vnoise(vec2(a1*3.7,1.)), t2 = .35+1.0*vnoise(vec2(a1*.16,13.))+.6*vnoise(vec2(a1*1.3,17.))+.25*vnoise(vec2(a1*5.,21.));
  float ed = e*57.29578; vec3 hzc = mix(vec3(.74,.83,.90)*uSkyDay, mix(vec3(.13,.13,.22), vec3(.46,.22,.18), pow(.5+.5*dot(normalize(d.xz+1e-5), normalize(vec2(-.92,.30))),3.))*uSkyEve, uEve);
  vec3 tr = mix(vec3(.17,.25,.12)*uSkyDay, vec3(.014,.018,.028)*uSkyEve, uEve);
  c = mix(c, mix(tr, hzc, .62), smoothstep(t1+.10,t1-.10,ed)); c = mix(c, mix(tr, hzc, .36), smoothstep(t2+.10,t2-.10,ed));
  c = mix(c, mix(vec3(.20,.27,.10)*uSkyDay, vec3(.02,.027,.03)*uSkyEve, uEve), smoothstep(.1,-1.5,ed)*.85);
  return c;
}
`;
const PROBE = /* glsl */`
uniform sampler2D uAtlasD, uAtlasE, uProbes, uRooms;
const vec2 ATL = vec2(${A.cols * A.cw}., ${A.rows * A.ch}.);
struct Pr { vec3 p, lo, hi; float inf, avg; vec2 rd; vec4 dir; float slot; };
int roomAt(vec3 q){ vec2 t = texelFetch(uRooms, clamp(ivec2(int(floor(q.x))+64, int(floor(-q.z))+96), ivec2(0), ivec2(255)), 0).rg; return int((q.y > 10.6 ? t.g : t.r)*255.+.5); }
Pr probe(int i){ Pr r; vec4 a = texelFetch(uProbes, ivec2(0,i),0), b = texelFetch(uProbes, ivec2(1,i),0), c = texelFetch(uProbes, ivec2(2,i),0); r.p = a.xyz; r.inf = a.w; r.lo = b.xyz; r.hi = c.xyz; r.slot = float(i);
  vec4 d = texelFetch(uProbes, ivec2(3,i),0), e = texelFetch(uProbes, ivec2(4,i),0); r.dir = mix(d, e, uEve); r.rd = vec2(b.w*(1.-uEve), c.w*uEve); r.avg = max(r.dir.w, 1e-4); return r; }
vec3 mainLight(int i){ vec3 d = vec3(0); if(uEve < 1.) d += texelFetch(uProbes, ivec2(3,i),0).xyz*(1.-uEve); if(uEve > 0.) d += texelFetch(uProbes, ivec2(4,i),0).xyz*uEve; return d; }
vec3 tile(sampler2D S, vec2 cell, vec3 l, vec2 u){ return textureLod(S, (cell+l.xy+1.+u*(l.z-2.))/ATL, 0.).rgb; }
vec3 levels(sampler2D S, vec2 cell, vec2 u, float r){
  if(r < .22) return mix(tile(S,cell,vec3(0,0,128),u), tile(S,cell,vec3(128,0,64),u), clamp((r-.05)/.17,0.,1.));
  if(r < .45) return mix(tile(S,cell,vec3(128,0,64),u), tile(S,cell,vec3(128,64,32),u), (r-.22)/.23);
  if(r < .75) return mix(tile(S,cell,vec3(128,64,32),u), tile(S,cell,vec3(160,64,16),u), (r-.45)/.30);
  return mix(tile(S,cell,vec3(160,64,16),u), tile(S,cell,vec3(160,80,16),u), (r-.75)/.25);
}
vec4 env1(Pr p, vec3 q, vec3 R, float r){                                 // rgb, and how much of the probe is there yet
  if(p.inf < .5){ vec3 o = clamp(q, p.lo+.05, p.hi-.05), s = sign(R)*max(abs(R), 1e-5), t = max((p.hi-o)/s, (p.lo-o)/s); R = o + R*min(t.x, min(t.y, t.z)) - p.p; }
  vec2 u = octE(normalize(R)), cell = vec2(mod(p.slot, ${A.cols}.)*${A.cw}., floor(p.slot/${A.cols}.)*${A.ch}.); vec3 c = vec3(0);
  if(p.rd.x > 0.) c += levels(uAtlasD, cell, u, r)*p.rd.x;
  if(p.rd.y > 0.) c += levels(uAtlasE, cell, u, r)*p.rd.y;
  return vec4(c, p.rd.x+p.rd.y);
}
vec3 env(Pr p, vec3 q, vec3 R, float r, vec3 L){
  vec4 c = env1(p, q, R, r);
  for(int k=5;k<7;k++){ vec4 e = texelFetch(uProbes, ivec2(k,int(p.slot)),0); if(e.x < .5) break; float d = abs((e.x < 1.5 ? q.x : -q.z)-e.y); if(d < 4.){ Pr o = probe(int(e.z+.5)); c = mix(c, env1(o, q, R, r), .5*smoothstep(4.,0.,d)); } }
  return c.rgb+L*.8*max(0., 1.-c.a);
}
vec2 brdf(float r, float nv){ vec4 q = r*vec4(-1,-.0275,-.572,.022)+vec4(1,.0425,1.04,-.04); float a = min(q.x*q.x, exp2(-9.28*nv))*q.x+q.y; return vec2(-1.04,1.04)*a+q.zw; }
`;
const VERT = COMMON + /* glsl */`
in vec3 position; in vec3 normal; in vec2 aUv;
#ifdef LM
in vec2 aUv2; out vec2 vUv2;
#else
in vec4 aDay, aEve; out vec3 vL; uniform vec2 uVScale;
#endif
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec4 uUv; uniform float uTime, uSway, uEve;
out vec3 vW, vN; out vec2 vUv;
void main(){
  vec4 w = modelMatrix*vec4(position-.5, 1.); vUv = uUv.xy+aUv*uUv.zw; vN = normal; vW = w.xyz;
#ifdef LM
  vUv2 = vec2(aUv2.x, 1.-aUv2.y);
#else
  vL = mix(uncapDay(pow(aDay.rgb, vec3(2.2))*uVScale.x, uVScale.x), uncapEve(pow(aEve.rgb, vec3(2.2))*uVScale.y, uVScale.y), uEve);
#endif
#ifdef SWAY
  float g = SWAY; vec3 p = w.xyz; float gust = .55+.45*sin(uTime*.35+p.x*.02+p.z*.03);
#ifdef BLADE
  g *= clamp(vUv.y, 0., 1.);
#endif
  w.xyz += uSway*g*gust*vec3(sin(uTime*1.3+p.x*.35+p.y*.2)+.4*sin(uTime*3.1+p.x*2.+p.z*1.7), .25*sin(uTime*2.3+p.x*1.3), cos(uTime*1.1+p.z*.4)+.4*sin(uTime*2.7+p.z*2.3+p.y));
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const FRAG = COMMON + TONE + /* glsl */`
uniform float uEve, uTime; uniform vec3 uSun, uColor, uHazeD, uHazeE; uniform vec3 uUnit; uniform float uRough, uMetal, uGlow, uSpec, uSheen, uSkyDay, uSkyEve;
uniform vec3 cameraPosition;
#ifdef MAP
uniform sampler2D uMap; uniform vec2 uMapSize;
#endif
#ifdef NMAP
uniform sampler2D uNmap; uniform float uBump;
#endif
#ifdef LM
uniform sampler2D uLmD, uLmE; uniform vec2 uLScale; in vec2 vUv2;
#else
in vec3 vL;
#endif
#if defined(WATER) || defined(POOL)
uniform sampler2D uWave;
#endif
#ifdef MIRROR
uniform sampler2D uMir; uniform mat4 uMirMat; uniform float uMirOn;
#endif
in vec3 vW, vN; in vec2 vUv; out vec4 outc;
` + PROBE + /* glsl */`
void main(){
  vec3 V = cameraPosition-vW; float dist = length(V); V /= dist; vec3 N = normalize(vN);
#ifdef TWO
  if(!gl_FrontFacing) N = -N;
#endif
  vec2 uv = vec2(vUv.x, 1.-vUv.y); vec3 col = uColor; float al = 1.;
#ifdef POOL
  vec2 cp = abs(vN.y) > .5 ? vW.xz : vec2(vW.x+vW.z, vW.y*.55); vec3 w1 = texture(uWave, vW.xz*.11+uTime*vec2(.021,.013)).rgb, w2 = texture(uWave, vW.xz*.083-uTime*vec2(.017,.023)+.37).rgb; float dep = max(-1.1-vW.y, 0.);
  uv += (w1.rg+w2.rg-1.)*.045*min(dep,1.);
#endif
#ifdef MAP
  vec4 tx = texture(uMap, uv); col = tx.rgb; al = tx.a;
#endif
#ifdef CUT
  vec2 dx = dFdx(uv*uMapSize), dy = dFdy(uv*uMapSize); float ml = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy)))); al *= 1.+ml*.28;   // keep far leaves from thinning out
  if(uCap > .5){ if(al < .5) discard; } else { al = (al-.5)/max(fwidth(al), 1e-3)+.5; if(al < .05) discard; al = min(al, 1.); }
#endif
  vec3 L;
#ifdef LM
  L = vec3(0); if(uEve < 1.) L += uncapDay(pow(texture(uLmD, vUv2).rgb, vec3(2.2))*uLScale.x, uLScale.x)*(1.-uEve); if(uEve > 0.) L += uncapEve(pow(texture(uLmE, vUv2).rgb, vec3(2.2))*uLScale.y, uLScale.y)*uEve;
#else
  L = vL;
#endif
  L += vec3(.0075,.0070,.0062);                                          // the eye never sees pure black: a windowless room by day stays readable
  vec3 q = vW+N*.35; vec3 Ng = N;
#if defined(NMAP) || defined(SPEC)
  int ri = roomAt(q);
#endif
#ifdef SPEC
  Pr pr = probe(ri);
#endif
#ifdef NMAP
  { vec3 t = texture(uNmap, uv).xyz*2.-1.; t.z = sqrt(max(0., 1.-dot(t.xy,t.xy))); t.xy *= uBump; vec3 a = dFdx(vW), b = dFdy(vW); vec2 s = dFdx(vUv), r = dFdy(vUv);
    vec3 b1 = cross(b,N), a1 = cross(N,a), T = b1*s.x+a1*r.x, B = b1*s.y+a1*r.y; float k = max(dot(T,T), dot(B,B)); if(k > 0.) N = normalize(mat3(T,B,Ng)*vec3(t.xy*inversesqrt(k), t.z)); }
#ifdef SPEC
  vec3 md = pr.dir.xyz;
#else
  vec3 md = mainLight(ri);
#endif
  L *= max(.25, (1.+dot(N,md))/(1.+dot(Ng,md)));          // relief: the baked light gets the main direction of light in this room
#endif
#ifdef POOL
  if(dep > 0.){ float ca = min(texture(uWave, cp*.16+uTime*vec2(.03,.017)).b, texture(uWave, cp*.145-uTime*vec2(.021,.029)+.5).b); L *= 1.+(2.1*ca-.35)*mix(1.,.35,uEve)*min(dep,1.); L *= exp(-dep*vec3(.30,.055,.045)); }
#endif
  float nv = clamp(dot(N,V), .02, 1.); vec3 c = col*L*(1.-uMetal);
#ifdef FUZZ
  c *= 1.+.55*pow(1.-max(dot(Ng,V),0.), 3.);                               // soft edge of looped cloth
#endif
#ifdef LEAF
  c *= 1.+.35*pow(max(dot(-V,uSun),0.),3.)*(1.-uEve);                     // light through leaves
#endif
#ifdef SCREEN
  c = col*(L*.75+uGlow*mix(.10,.05,uEve)*vec3(1.,.98,.94));
#endif
#ifdef GLOW
  c = col*(L*.6+uGlow*mix(.0,1.,uEve)*vec3(1.,.80,.56)+uGlow*.0);
#endif
#ifdef FLAME
  { float f = vnoise(vec2(uTime*5.,floor(vW.x*.7)))*.35+.75; vec2 fu = uv; fu.x += (vnoise(vec2(uv.x*4.+vW.z, uv.y*5.+uTime*3.4))-.5)*.16*(1.-uv.y); fu.y = mix(fu.y, 1., (vnoise(vec2(uTime*2.6+vW.x*3., vW.z*2.))-.5)*.22);
    vec4 fl = texture(uMap, fu); c = fl.rgb*fl.rgb*vec3(1.,.72,.42)*uGlow*f; al = fl.a*.9; if(uCap < .5) c *= uUnit; }
#endif
#ifdef EMBER
  c = col*uGlow*(.5+.6*vnoise(vW.xz*3.+uTime*.6)); if(uCap < .5) c *= uUnit;
#endif
#ifdef MIRROR
  if(uMirOn > .5){ vec4 mp = uMirMat*vec4(vW,1.); c = texture(uMir, mp.xy/mp.w).rgb*vec3(.93,.95,.95); outc = show(c, 1.); return; }
#endif
#ifdef SPEC
  if(uSpec > 0.){
    vec3 R = reflect(-V,N); R = normalize(R+Ng*max(0., .02-dot(R,Ng))); vec3 F0 = mix(vec3(.04), col, uMetal); vec2 ab = brdf(uRough, nv);
    vec3 E = env(pr, q, R, uRough, L); float occ = clamp(lum(L)/pr.avg*1.15+.08, 0., 1.);
#ifdef MIRROR
    occ = 1.;
#endif
    c += E*(F0*ab.x+ab.y)*mix(1., occ, .85)*uSpec*uSheen;
  }
#endif
  if(uSpec <= 0.) c += col*L*uMetal*.8;
#ifdef MUTE
  c = mix(vec3(lum(c)), c, .4);
#endif
#ifdef GLASS
  { float nvg = max(dot(Ng,V), 0.), f = .055+.945*pow(1.-nvg, 5.); vec3 R = reflect(-V,Ng); vec3 E = env(pr, q, R, .05, L); float g = clamp(f*(1.+.5*f), 0., .92);
    outc = show(E, 1.); outc.a = g; outc.rgb *= g; if(uCap > .5) outc = vec4(0); return; }
#endif
#ifdef WATER
  { vec2 p = vW.xz; vec3 a = texture(uWave, p*.09+uTime*vec2(.018,.011)).rgb+texture(uWave, p*.137-uTime*vec2(.015,.021)+.3).rgb+.5*texture(uWave, p*.41+uTime*vec2(-.04,.05)).rgb-1.25;
    vec3 n = normalize(vec3(a.x*.20, 1., a.y*.20)); float k = max(dot(n,V), 0.), f = .02+.98*pow(1.-k, 5.); vec3 R = reflect(-V,n); R.y = abs(R.y)+.01; R = normalize(R);
    vec3 E = env(pr, q, R, .06, L); E += vec3(1.,.92,.78)*uSkyDay*(1.-uEve)*28.*pow(max(dot(R,uSun),0.), 900.)*step(.02, lum(L));
    float path = 4./max(.35, sqrt(1.-(1.-k*k)*.56)), t = 1.-exp(-path*.055); vec3 deep = vec3(.045,.36,.38)*L; float A = f+t*(1.-f); c = (E*f+deep*t*(1.-f))/A;
    outc = show(c, 1.); outc.a = clamp(pow(A,.85), 0., 1.); outc.rgb *= outc.a; return; }
#endif
#ifdef SHEER
  { float k = max(abs(dot(Ng,V)), .15); al = 1.-pow(.42, 1./k); al = clamp(al, 0., .97); c = col*L*1.05; }
#endif
  float h = 1.-exp(-max(dist-70., 0.)*.0009); c = mix(c, mix(uHazeD*uSkyDay, uHazeE*uSkyEve, uEve), h*step(uCap,.5));
  outc = show(c, al);
#ifdef BLEND
  outc.rgb *= outc.a;
#endif
#ifndef CUT
#ifndef BLEND
  outc.a = 1.;
#endif
#endif
#ifdef WHITE
  if(uCap > .5) outc.a = 8.+clamp(log2(max(L.r,1e-4)/max(L.b,1e-4)), -2.9, 2.9);   // for the white balance: how warm is the light on this white wall
#endif
}`;
const QUAD_V = /* glsl */`in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;

// ------------------------------------------------------------------ walking: solids, surfaces, path finding
function makeNav(solids, walks) {
  const CS = 4, X0 = -70, Y0 = -100, GW = 70, GH = 72, hashS = new Map(), hashW = new Map(), key = (i, j) => i * 512 + j;
  const put = (m, b, n, pad) => { for (let i = Math.floor((b[0] - pad - X0) / CS); i <= Math.floor((b[2] + pad - X0) / CS); i++) for (let j = Math.floor((b[1] - pad - Y0) / CS); j <= Math.floor((b[3] + pad - Y0) / CS); j++) { const k = key(i, j); let a = m.get(k); if (!a) m.set(k, a = []); a.push(n); } };
  solids.forEach((s, n) => put(hashS, [s[0], s[1], s[3], s[4]], n, RAD + .1)); walks.forEach((w, n) => put(hashW, w, n, .35));
  const near = (m, x, y) => m.get(key(Math.floor((x - X0) / CS), Math.floor((y - Y0) / CS))) || [];
  const wz = (w, x, y) => w[4] === w[5] ? w[4] : lerp(w[4], w[5], w[6] === 'y' ? clamp((y - w[1]) / (w[3] - w[1]), 0, 1) : clamp((x - w[0]) / (w[2] - w[0]), 0, 1));
  // highest surface at or below zmax, or null
  const floorAt = (x, y, zmax, tol = .3) => { let b = null; for (const n of near(hashW, x, y)) { const w = walks[n]; if (x < w[0] - tol || x > w[2] + tol || y < w[1] - tol || y > w[3] + tol) continue; const z = wz(w, x, y); if (z <= zmax && (b === null || z > b)) b = z; } return b; };
  const hits = (x, y, z, r = RAD) => { for (const n of near(hashS, x, y)) { const s = solids[n]; if (s[2] >= z + HEAD || s[5] <= z + .9) continue; const dx = x - clamp(x, s[0], s[3]), dy = y - clamp(y, s[1], s[4]); if (dx * dx + dy * dy < r * r) return true; } return false; };
  // push a round body out of every box it touches
  const pushOut = p => {
    for (let it = 0; it < 5; it++) { let moved = false;
      for (const n of near(hashS, p.x, p.y)) { const s = solids[n]; if (s[2] >= p.z + HEAD || s[5] <= p.z + .9) continue;
        const dx = p.x - clamp(p.x, s[0], s[3]), dy = p.y - clamp(p.y, s[1], s[4]), d2 = dx * dx + dy * dy; if (d2 >= RAD * RAD - 1e-6) continue; moved = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (RAD - d + 1e-4) / d; p.x += dx * k; p.y += dy * k; }
        else { const e = [p.x - s[0], s[3] - p.x, p.y - s[1], s[4] - p.y], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = s[0] - RAD; else if (m === 1) p.x = s[3] + RAD; else if (m === 2) p.y = s[1] - RAD; else p.y = s[4] + RAD; } }
      if (!moved) return true; }
    return !hits(p.x, p.y, p.z, RAD - .02); };
  // one step with sliding. p {x,y,z} is changed in place
  const move = (p, dx, dy) => {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .2)); dx /= n; dy /= n; let went = false;
    for (let i = 0; i < n; i++) { let ok = false; const free = !hits(p.x, p.y, p.z, RAD - .05);
      for (const [a, b] of [[dx, dy], [dx, 0], [0, dy]]) { if (!a && !b) continue; const t = { x: p.x + a, y: p.y + b, z: p.z }, fit = pushOut(t); if (!fit && free) continue;
        if (Math.hypot(t.x - p.x, t.y - p.y) > .6 && free) continue; const z = floorAt(t.x, t.y, p.z + STEP); if (z === null || z < p.z - 1.6) continue; if (free && hits(t.x, t.y, z, RAD - .05)) continue; p.x = t.x; p.y = t.y; p.z = z; ok = true; break; }
      if (!ok) break; went = true; }
    return went; };

  // grid of standable places, two floors deep, half a foot apart
  let G = null;
  const build = () => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const w of walks) { x0 = Math.min(x0, w[0]); y0 = Math.min(y0, w[1]); x1 = Math.max(x1, w[2]); y1 = Math.max(y1, w[3]); }
    const S = .5, W = Math.ceil((x1 - x0) / S) + 1, H = Math.ceil((y1 - y0) / S) + 1, z = new Float32Array(W * H * 2).fill(NaN), bad = new Uint8Array(W * H * 2);
    const cells = (a, b, c, d, f) => { for (let j = Math.max(0, Math.ceil((b - y0) / S)); j <= Math.min(H - 1, Math.floor((d - y0) / S)); j++) for (let i = Math.max(0, Math.ceil((a - x0) / S)); i <= Math.min(W - 1, Math.floor((c - x0) / S)); i++) f((j * W + i) * 2, x0 + i * S, y0 + j * S); };
    for (const w of walks) cells(w[0] - .2, w[1] - .2, w[2] + .2, w[3] + .2, (k, x, y) => { const v = wz(w, x, y);     // slot 0: lower surface, slot 1: upper (3 ft or more above)
      const a = z[k], b = z[k + 1]; if (Number.isNaN(a)) z[k] = v; else if (Math.abs(v - a) < 3) z[k] = Math.max(a, v); else if (v > a) z[k + 1] = Number.isNaN(b) || Math.abs(v - b) < 3 ? Math.max(v, b || v) : b; else { z[k + 1] = Number.isNaN(b) ? a : b; z[k] = v; } });
    const R = RAD + .02; for (const s of solids) cells(s[0] - R - .5, s[1] - R - .5, s[3] + R + .5, s[4] + R + .5, (k, x, y) => { const dx = x - clamp(x, s[0], s[3]), dy = y - clamp(y, s[1], s[4]), d = Math.hypot(dx, dy);
      for (let l = 0; l < 2; l++) { const f = z[k + l]; if (Number.isNaN(f) || s[2] >= f + HEAD || s[5] <= f + .9) continue; if (d < R) bad[k + l] = 2; else if (d < R + .45 && !bad[k + l]) bad[k + l] = 1; } });
    G = { x0, y0, S, W, H, z, bad, g: new Float32Array(W * H * 2), from: new Int32Array(W * H * 2), seen: new Int32Array(W * H * 2), run: 0 }; };
  const nodeNear = (x, y, zz, reach = 5) => { if (!G) build(); const { x0, y0, S, W, H, z, bad } = G; let best = -1, bd = 1e9; const n = Math.ceil(reach / S), ci = Math.round((x - x0) / S), cj = Math.round((y - y0) / S);
    for (let j = Math.max(0, cj - n); j <= Math.min(H - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(W - 1, ci + n); i++) for (let l = 0; l < 2; l++) { const k = (j * W + i) * 2 + l; if (bad[k] > 1 || Number.isNaN(z[k]) || Math.abs(z[k] - zz) > 2.6) continue; const d = Math.hypot(x0 + i * S - x, y0 + j * S - y) + Math.abs(z[k] - zz) * 1.5 + (bad[k] ? .2 : 0); if (d < bd) { bd = d; best = k; } }
    return best; };
  const at = k => ({ x: G.x0 + ((k >> 1) % G.W) * G.S, y: G.y0 + Math.floor((k >> 1) / G.W) * G.S, z: G.z[k] });
  const clear = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / .25); let z = a.z; for (let i = 1; i <= n; i++) { const x = lerp(a.x, b.x, i / n), y = lerp(a.y, b.y, i / n), f = floorAt(x, y, z + .6); if (f === null || Math.abs(f - z) > .6 || hits(x, y, f, RAD + .01)) return false; z = f; } return Math.abs(z - b.z) < .7; };
  const path = (p, q) => { // A*, then pull the string tight
    const a = nodeNear(p.x, p.y, p.z), b = nodeNear(q.x, q.y, q.z); if (a < 0 || b < 0) return null; const { S, W, H, z, bad, g, from, seen } = G, run = ++G.run, end = at(b), heap = [], open = (k, f) => { let i = heap.length; heap.push([f, k]); while (i) { const u = (i - 1) >> 1; if (heap[u][0] <= heap[i][0]) break;[heap[u], heap[i]] = [heap[i], heap[u]]; i = u; } }, pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    const hh = k => { const i = (k >> 1) % W, j = Math.floor((k >> 1) / W), dx = Math.abs(G.x0 + i * S - end.x), dy = Math.abs(G.y0 + j * S - end.y); return Math.max(dx, dy) + .414 * Math.min(dx, dy) + Math.abs(z[k] - end.z) * .8; };
    g[a] = 0; from[a] = -1; seen[a] = run; open(a, hh(a)); let done = -1, near = a, nh = hh(a), n = 0;
    while (heap.length && n++ < 160000) { const [f, k] = pop(); if (k === b) { done = b; break; } const hk = hh(k); if (f > g[k] + hk + .01) continue; if (hk < nh) { nh = hk; near = k; } const c = k >> 1, i = c % W, j = Math.floor(c / W);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= W || v >= H) continue; for (let l = 0; l < 2; l++) { const m = (v * W + u) * 2 + l; if (bad[m] > 1 || !(Math.abs(z[m] - z[k]) <= .85)) continue;
          if (di && dj) { const s1 = (j * W + u) * 2, s2 = (v * W + i) * 2; if ((bad[s1] > 1 || Number.isNaN(z[s1])) && (bad[s1 + 1] > 1 || Number.isNaN(z[s1 + 1]))) continue; if ((bad[s2] > 1 || Number.isNaN(z[s2])) && (bad[s2 + 1] > 1 || Number.isNaN(z[s2 + 1]))) continue; }
          const t = g[k] + S * (di && dj ? 1.4142 : 1) * (bad[m] ? 1.7 : 1); if (seen[m] !== run || t < g[m] - 1e-4) { seen[m] = run; g[m] = t; from[m] = k; open(m, t + hh(m)); } } } }
    let k = done < 0 ? near : done; const P = []; while (k >= 0) { P.push(at(k)); k = from[k]; } P.reverse(); if (done >= 0 && !hits(q.x, q.y, end.z, RAD + .01) && floorAt(q.x, q.y, end.z + .5) !== null) P.push({ x: q.x, y: q.y, z: end.z });
    const out = []; let i = 0, cur = { x: p.x, y: p.y, z: p.z }; while (i < P.length) { let j = Math.min(P.length - 1, i + 60); while (j > i && !clear(cur, P[j])) j--; out.push(P[j]); cur = P[j]; i = j + 1; }
    return out; };
  // what a ray from the eye meets first: a surface to stand on, or the side of something
  const pick = (o, d) => { let t = 160, hit = null;
    for (const w of walks) { const flat = w[4] === w[5]; let k; if (flat) { if (d.z > -1e-4) continue; k = (w[4] - o.z) / d.z; } else { const s = (w[5] - w[4]) / (w[6] === 'y' ? w[3] - w[1] : w[2] - w[0]), a = w[6] === 'y' ? [o.y - w[1], d.y] : [o.x - w[0], d.x], den = d.z - s * a[1]; if (Math.abs(den) < 1e-6) continue; k = (w[4] + s * a[0] - o.z) / den; } if (k <= 0 || k >= t) continue; const x = o.x + d.x * k, y = o.y + d.y * k; if (x < w[0] || x > w[2] || y < w[1] || y > w[3]) continue; t = k; hit = { x, y, z: o.z + d.z * k, floor: true }; }
    for (const s of solids) { let a = 0, b = t; for (const [c, i] of [['x', 0], ['y', 1], ['z', 2]]) { const v = d[c]; if (Math.abs(v) < 1e-9) { if (o[c] < s[i] || o[c] > s[i + 3]) { b = -1; break; } continue; } let p = (s[i] - o[c]) / v, q = (s[i + 3] - o[c]) / v; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); } if (b >= a && a > .3 && a < t) { t = a; hit = { x: o.x + d.x * a, y: o.y + d.y * a, z: o.z + d.z * a, floor: false }; } }
    return hit; };
  return { floorAt, hits, pushOut, move, path, pick, nodeNear, at, build, get grid() { return G; } };
}

// ------------------------------------------------------------------ start
export async function start({ canvas, base = '', data = 'out/', tex = 'tex/', onProgress, onRoom, onReady, onStats, start: first = null, pixelRatio = null } = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(pointer: coarse)').matches;
  // The canvas must be opaque. three always asks for one with alpha, and then the partial alpha that leaf edges need for
  // alpha to coverage lets the page shine through as a pale outline. So the context is made here.
  const attr = { alpha: false, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }, context = canvas.getContext('webgl2', attr) || undefined;
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...attr });
  renderer.autoClear = true; renderer.setClearColor(0x000000, 1); renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  renderer.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || (a.object.userData.near || 0) - (b.object.userData.near || 0) || a.id - b.id);
  const maxRatio = Math.min(pixelRatio || devicePixelRatio || 1, 2); let ratio = maxRatio;
  const camera = new THREE.PerspectiveCamera(70, 1, .12, 5000); camera.rotation.order = 'YXZ';

  // shared uniforms: every material points at the same objects
  const U = { uEve: { value: 0 }, uTime: { value: 0 }, uSway: { value: calm ? 0 : 1 }, uExp: { value: V3(1, 1, 1) }, uCap: { value: 0 }, uPull: { value: 0 }, uExpO: { value: V3(1, 1, 1) }, uPullO: { value: 0 }, uGam: { value: 1.28 }, uUnit: { value: V3(1, 1, 1) }, uSpec: { value: 1 }, uSun: { value: SUN }, uSkyDay: { value: 1.3 }, uSkyEve: { value: .55 },
    uHazeD: { value: V3(.80, .88, .96) }, uHazeE: { value: V3(.25, .22, .32) }, uCloud: { value: null }, uWave: { value: null }, uAtlasD: { value: null }, uAtlasE: { value: null }, uProbes: { value: null }, uRooms: { value: null }, uVScale: { value: new THREE.Vector2(1, 1) } };
  const airy = o => ({ uExp: o ? U.uExpO : U.uExp, uPull: o ? U.uPullO : U.uPull });      // the garden has an exposure of its own, gentler when seen from a room
  const shared = (...k) => Object.fromEntries(k.map(n => [n, U[n]]));

  let W = null;                  // the loaded world (rebuilt after a lost context)
  let dead = false, active = true, raf = 0, last = 0, mode = 'day', eveTo = 0, eveT = 1, eveFrom = 0, idle = 0;
  const me = { x: 40, y: 20, z: 0, eye: 0, yaw: 0, pitch: -.04, vx: 0, vy: 0, wy: 0, wp: 0, path: null, stuck: 0 }, stick = { x: 0, y: 0 }, keys = new Set();
  let room = null, fade = 0, fadeTo = 0, expo = V3(1, 1, 1), nav = null, json = null;

  // ---------------------------------------------------------------- loading
  const P = { v: {}, w: {} }, prog = (k, v) => { P.v[k] = v; let a = 0, b = 0; for (const n in P.w) { a += P.w[n] * (P.v[n] || 0); b += P.w[n]; } onProgress && onProgress(Math.min(.999, a / b), k); };
  const get = async u => { const r = await fetch(base + u); if (!r.ok) throw new Error(u + ' ' + r.status); return r; };
  const bitmap = async (u, max) => { const b = await (await get(u)).blob(), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let i = await createImageBitmap(b, o); if (max && i.width > max) { const h = Math.round(i.height * max / i.width); i.close(); i = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: h, resizeQuality: 'high' }); } return i; };
  const pool = async (jobs, n = 6) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length && !dead) await jobs[i++](); })); };
  const texture = (img, { srgb = false, repeat = true, mip = true, rg = false, aniso = phone ? 4 : 8 } = {}) => {
    const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); if (rg) t.format = THREE.RGFormat;
    t.needsUpdate = true; renderer.initTexture(t); const w = img.width, h = img.height; t.userData = { w, h }; if (img.close) { img.close(); t.source.data = { width: w, height: h }; } W && W.trash.push(t); return t; };
  const pixel = (...c) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; W && W.trash.push(t); return t; };

  // full screen passes
  const quadGeo = new THREE.BufferGeometry(); quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; const quadScene = new THREE.Scene(); quadScene.add(quad); const quadCam = new THREE.Camera();
  const raw = o => { const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, ...o }); W && W.trash.push(m); return m; };
  const pass = (mat, rt, vp) => { quad.material = mat; const ac = renderer.autoClear; renderer.autoClear = false; if (vp) { rt.viewport.set(...vp); rt.scissor.set(...vp); rt.scissorTest = true; } renderer.setRenderTarget(rt); renderer.render(quadScene, quadCam); renderer.setRenderTarget(null); renderer.autoClear = ac; };
  const target = (w, h, o = {}) => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); t.texture.colorSpace = THREE.NoColorSpace; W.trash.push(t); return t; };

  // ---------------------------------------------------------------- world
  async function load() {
    W = { trash: [], scene: new THREE.Scene(), meshes: [], probes: [], queue: [], lampMesh: null, lm: [], mirrors: [], ramps: [], warm: [], hold: 0 }; P.v = {}; P.w = {}; W.scene.matrixWorldAutoUpdate = false;
    P.w = { plan: .3, house: 5, light: 5, textures: 4, reflections: 2 }; prog('plan', 0);
    json = await (await get(data + 'walk.json')).json(); prog('plan', 1);
    const used = Object.keys(json.mats), maps = used.filter(n => json.mats[n].map), norms = used.filter(n => json.mats[n].normalMap);
    // geometry.json is a list of base64 pieces of one binary block; walk.json binBytes is its size
    const binJob = (async () => {
      const r = await get(data + 'geometry.json'), n = json.binBytes, out = new Uint8Array(n), rd = r.body.getReader(), td = new TextDecoder(); let k = 0, seen = 0, rest = '';
      const put = t => { const s = atob(t); for (let i = 0; i < s.length; i++) out[k + i] = s.charCodeAt(i); k += s.length; };
      for (;;) {
        const { done, value } = await rd.read(); if (done) break; seen += value.length; rest += td.decode(value, { stream: true }); prog('house', Math.min(1, seen / (n * 4 / 3)));
        for (let e; (e = rest.indexOf('"', rest.indexOf('"') + 1)) > 0;) { put(rest.slice(rest.indexOf('"') + 1, e)); rest = rest.slice(e + 1); }
      }
      if (k !== n) throw new Error('geometry incomplete'); prog('house', 1); return out.buffer;
    })();
    W.tex = {}; W.norm = {}; const flat = pixel(128, 128, 255, 255), black = pixel(0, 0, 0, 255); W.black = black; let nl = 0, nt = 0;
    const lmCap = Math.min(renderer.capabilities.maxTextureSize, 4096);
    const jobs = [...json.lm.map((l, i) => async () => { W.lm[i] = { day: { value: texture(await bitmap(data + l.day, lmCap), { repeat: false, aniso: 2 }) }, eve: { value: black } }; prog('light', ++nl / json.lm.length); }),
      ...maps.map(n => async () => { try { const cut = /cut/.test(json.mats[n].flags); W.tex[n] = texture(await bitmap(tex + n + '.webp', phone ? 1024 : 2048), { srgb: true, repeat: !!json.mats[n].tile, aniso: cut ? 2 : undefined }); } catch (e) { console.warn('no texture', n); json.mats[n].map = false; } prog('textures', ++nt / maps.length); })];
    if (!json.lm.length) prog('light', 1); if (!maps.length) prog('textures', 1);
    const [bin] = await Promise.all([binJob, pool(jobs)]); if (dead) return;
    U.uVScale.value.set(json.vScale.day, json.vScale.eve);
    skyTextures(); planTextures(); unpackVis(); batches(bin, flat); outdoors(); lampGlow(); marker();
    nav = makeNav(json.solids, json.walks); nav.build();
    W.norms = async () => { await pool(norms.map(n => async () => { try { const t = texture(await bitmap(tex + n + '_n.webp', phone ? 512 : 1024), { rg: true }); W.norm[n].value = t; } catch (e) { console.warn('no normal map', n); } }), 3); };
    W.eveLm = null;
  }
  const eveningLight = () => W.eveLm || (W.eveLm = pool(json.lm.map((l, i) => async () => { const w = W, t = texture(await bitmap(data + l.eve, 4096), { repeat: false, aniso: 2 }); w.lm[i].eve.value = t; }), 2));

  function batches(bin, flat) {
    const M = json.mats, dirTex = {};
    for (const b of json.batches) {
      const m = M[b.mat], f = m.flags || '', g = new THREE.BufferGeometry(), is = r => new RegExp('\\b' + r + '\\b').test(f), lm = b.lm >= 0;
      const add = (name, T, off, size, n = b.n) => { const a = new THREE.BufferAttribute(new T(bin, off, n * size), size, true); a.onUpload(dropCopy); g.setAttribute(name, a); };
      add('position', Uint16Array, b.pos, 4); add('normal', Int8Array, b.nrm, 4); add('aUv', Uint16Array, b.uv, 2); if (lm) add('aUv2', Uint16Array, b.uv2, 2); else { add('aDay', Uint8Array, b.day, 4); add('aEve', Uint8Array, b.eve, 4); }
      const I = b.idx32 ? new Uint32Array(bin, b.idx, b.t) : new Uint16Array(bin, b.idx, b.t), ix = new THREE.BufferAttribute(I, 1); ix.onUpload(dropCopy); g.setIndex(ix);
      const out = /^y_/.test(b.zone), leaf = /^(leaf_|grassblade|pampas)/.test(b.mat), D = {}, u = { ...airy(out || b.zone === 'ext'), ...shared('uEve', 'uTime', 'uSway', 'uCap', 'uGam', 'uUnit', 'uSpec', 'uSun', 'uSkyDay', 'uSkyEve', 'uHazeD', 'uHazeE', 'uAtlasD', 'uAtlasE', 'uProbes', 'uRooms', 'uVScale', 'uWave') };
      const c = new THREE.Color().setStyle(m.color, THREE.SRGBColorSpace); c.convertSRGBToLinear && 0; u.uColor = { value: V3(c.r, c.g, c.b) }; u.uRough = { value: m.rough * (/^(tilewood|oakfloor|genkan|bathtile|conc|quartz)$/.test(b.mat) ? .68 : 1) };   // floors a touch glossier than life: windows show in them
      u.uMetal = { value: m.metal >= .9 ? 1 : m.metal * .5 }; u.uUv = { value: new THREE.Vector4(...b.uvMin, ...b.uvSize) }; u.uGlow = { value: 1 }; u.uSheen = { value: b.mat === 'blackmetal' || b.mat === 'black' ? .42 : 1 };
      if (lm) { D.LM = 1; u.uLmD = W.lm[b.lm].day; u.uLmE = W.lm[b.lm].eve; u.uLScale = { value: new THREE.Vector2(json.lm[b.lm].dayScale, json.lm[b.lm].eveScale) }; }
      if (m.map && W.tex[b.mat]) { D.MAP = 1; u.uMap = { value: W.tex[b.mat] }; const s = W.tex[b.mat].userData; u.uMapSize = { value: new THREE.Vector2(s.w, s.h) }; }
      if (m.normalMap) { D.NMAP = 1; u.uNmap = W.norm[b.mat] || (W.norm[b.mat] = { value: flat }); u.uBump = { value: { tilewood: .55, oakfloor: .55, plaster: .5, ceilwood: .8 }[b.mat] || .9 }; }
      if (is('two')) D.TWO = 1; if (is('cut') && !is('emit')) D.CUT = 1; let o = {}, order = 1;
      const glass = is('glass'), water = is('water'), sheer = is('sheer'), mirror = is('mirror'), flame = b.mat === 'flame';
      if (glass) { D.GLASS = 1; order = 12; } if (water) { D.WATER = 1; order = 10; } if (sheer) { D.SHEER = 1; D.BLEND = 1; order = 14; } if (mirror) { D.MIRROR = 1; u.uColor.value.set(.93, .95, .95); u.uRough.value = .03; u.uMir = { value: null }; u.uMirMat = { value: new THREE.Matrix4() }; u.uMirOn = { value: 0 }; }
      if (flame) { D.FLAME = 1; D.BLEND = 1; order = 13; u.uGlow.value = 1.7; } else if (b.mat === 'ember') { D.EMBER = 1; u.uGlow.value = .9; } else if (is('emit')) { D.GLOW = 1; u.uGlow.value = b.mat === 'glow' ? 2.2 : 1.05; }
      if (b.mat === 'screen') D.SCREEN = 1; if (b.mat === 'plaster' && !out && b.zone !== 'ext') D.WHITE = 1; if (b.mat === 'black' || b.mat === 'blackmetal') D.MUTE = 1; if (/^(boucle|knit|linen|oat|clay|ochre|sage|charcoal|rug_)/.test(b.mat)) D.FUZZ = 1; if (leaf) D.LEAF = 1; if (b.mat === 'pooltile') D.POOL = 1;
      if (glass || water || mirror || (m.rough < .86 && !leaf && !sheer && !is('emit') && !/^(plaster|soil|mulch|lawn|basket)/.test(b.mat))) D.SPEC = 1;
      if (leaf && out) { D.SWAY = /grass|pampas/.test(b.mat) ? '.16' : '.055'; if (/grass|pampas/.test(b.mat)) D.BLADE = 1; }
      const blend = glass || water || sheer || flame; if (blend) o = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: flame ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }; if (D.CUT) { o.alphaToCoverage = true; order = 3; }
      const mat = raw({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, defines: D, side: is('two') ? THREE.DoubleSide : THREE.FrontSide, ...o }), mesh = new THREE.Mesh(g, mat);
      const s = b.size.map(v => Math.max(v, 1e-5)); mesh.position.set(b.min[0] + s[0] / 2, b.min[1] + s[1] / 2, b.min[2] + s[2] / 2); mesh.scale.set(...s); mesh.updateMatrix(); mesh.updateMatrixWorld(true); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = order;
      g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), .9); mesh.userData = { zone: b.zone, box: new THREE.Box3(V3(...b.min).subScalar(.2), V3(b.min[0] + s[0], b.min[1] + s[1], b.min[2] + s[2]).addScalar(.2)), mat: b.mat, blend, vis: W.vis ? W.vis.ix.get(`${b.mat}|${b.zone}|${lm ? 1 : 0}`) ?? -1 : -1, near: 0 }; W.scene.add(mesh); W.meshes.push(mesh); W.trash.push(g);
      if (mirror) splitMirror(mesh, b, new Uint16Array(bin, b.pos, b.n * 4), I);
    }
  }

  // Every flat mirror becomes a mesh of its own, so it can show a true reflection
  function splitMirror(mesh, b, pos, I) {
    const at = i => V3(b.min[0] + pos[i * 4] / 65535 * b.size[0], b.min[1] + pos[i * 4 + 1] / 65535 * b.size[1], b.min[2] + pos[i * 4 + 2] / 65535 * b.size[2]), planes = [], rest = [];
    for (let t = 0; t < I.length; t += 3) { const [p, q, r] = [at(I[t]), at(I[t + 1]), at(I[t + 2])], n = q.clone().sub(p).cross(r.clone().sub(p)), a = n.length() / 2; if (a < 1e-7) continue; n.normalize(); const c = p.clone().add(q).add(r).divideScalar(3); let g = planes.find(o => o.n.dot(n) > .9995 && Math.abs(o.n.dot(c) - o.d) < .02 && o.box.distanceToPoint(c) < 1.5); if (!g) planes.push(g = { n, d: n.dot(c), a: 0, box: new THREE.Box3(), I: [] }); g.a += a; for (const v of [p, q, r]) g.box.expandByPoint(v); g.I.push(I[t], I[t + 1], I[t + 2]); }
    for (const g of planes) if (g.a < 1.2) rest.push(...g.I); mesh.geometry.setIndex(rest.length ? rest : [0, 0, 0]);
    for (const g of planes) if (g.a >= 1.2) { const o = mesh.geometry.clone(); for (const k in mesh.geometry.attributes) o.setAttribute(k, mesh.geometry.attributes[k]); o.setIndex(g.I); const q = mesh.material, m = raw({ vertexShader: VERT, fragmentShader: FRAG, defines: q.defines, side: q.side, uniforms: { ...q.uniforms, uMir: { value: null }, uMirMat: { value: new THREE.Matrix4() }, uMirOn: { value: 0 } } }), k = new THREE.Mesh(o, m);
      k.matrixAutoUpdate = false; k.matrix.copy(mesh.matrix); k.matrixWorld.copy(mesh.matrixWorld); k.frustumCulled = false; k.renderOrder = mesh.renderOrder; k.userData = { zone: b.zone, mat: 'mirror', vis: mesh.userData.vis, near: 0, box: g.box.clone().expandByScalar(.05), plane: g }; W.scene.add(k); W.meshes.push(k); W.mirrors.push(k); W.trash.push(o); }
  }
  const vcam = new THREE.PerspectiveCamera(), refl = { v: V3(0, 0, 0), t: V3(0, 0, 0), q: new THREE.Vector4(), p: new THREE.Plane(), r: new THREE.Matrix4() };
  // The nearest mirror in view gets a second, smaller picture from behind the glass; the others use the probe of the room
  function mirrors() {
    let best = null, bd = 26; for (const m of W.mirrors) { m.material.uniforms.uMirOn.value = 0; if (!m.visible) continue; const g = m.userData.plane, h = g.n.dot(camera.position) - g.d; if (h < .05) continue; const d = m.userData.box.distanceToPoint(camera.position); if (d < bd) { bd = d; best = m; } }
    if (!best) return false; const g = best.userData.plane, w = renderer.domElement.width, h = renderer.domElement.height, k = Math.min(.75, 900 / Math.max(w, h)), rw = Math.round(w * k), rh = Math.round(h * k); if (!W.mirRT) W.mirRT = target(rw, rh, { depthBuffer: true, samples: phone ? 0 : 4 }); if (W.mirRT.width !== rw || W.mirRT.height !== rh) W.mirRT.setSize(rw, rh);
    const c = g.box.getCenter(refl.v), { t, q, p, r } = refl; vcam.position.copy(camera.position).sub(c).reflect(g.n).add(c); r.extractRotation(camera.matrixWorld); t.set(0, 0, -1).applyMatrix4(r).reflect(g.n).add(vcam.position); vcam.up.set(0, 1, 0).applyMatrix4(r).reflect(g.n); vcam.lookAt(t); vcam.near = camera.near; vcam.far = camera.far; vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.updateMatrixWorld(true);
    const u = best.material.uniforms; u.uMirMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse); u.uMir.value = W.mirRT.texture; const n = cull(vcam, viewFrom(me.x, me.y, me.eye + EYE)); best.visible = false;
    p.setFromNormalAndCoplanarPoint(g.n, c).applyMatrix4(vcam.matrixWorldInverse); q.set(p.normal.x, p.normal.y, p.normal.z, p.constant); const M = vcam.projectionMatrix, e = M.elements, s = V3((Math.sign(q.x) + e[8]) / e[0], (Math.sign(q.y) + e[9]) / e[5], -1), sw = (1 + e[10]) / e[14]; q.multiplyScalar(2 / (q.x * s.x + q.y * s.y + q.z * s.z + q.w * sw)); e[2] = q.x; e[6] = q.y; e[10] = q.z + 1 - .003; e[14] = q.w; vcam.projectionMatrixInverse.copy(M).invert();   // cut away what is behind the mirror
    U.uCap.value = 1; const rg = W.ring.visible; W.ring.visible = false; renderer.setRenderTarget(W.mirRT); renderer.clear(); renderer.render(W.scene, vcam); renderer.setRenderTarget(null); U.uCap.value = 0; W.ring.visible = rg; u.uMirOn.value = 1; return true;
  }

  function skyTextures() {
    // clouds: R cover, G how much sun reaches them, B high thin veil. Hemisphere, azimuth by sqrt(elevation)
    const t = target(phone ? 1536 : 2048, 512, { type: THREE.UnsignedByteType }); t.texture.wrapS = THREE.RepeatWrapping;
    pass(raw({ vertexShader: QUAD_V, fragmentShader: COMMON + `in vec2 vUv; out vec4 o; uniform vec3 uSun;
      float cov(vec2 p){ float f = fbm(p*.9+fbm(p*.7+3.)*.9), b = vnoise(p*.23+5.); return smoothstep(.60,.90,f*.82+b*.36); }
      void main(){ float e = vUv.y*vUv.y*1.5707963, a = (vUv.x-.5)*6.2831853; vec3 d = vec3(cos(e)*cos(a), sin(e), cos(e)*sin(a)); vec2 p = d.xz/(d.y+.16)*1.5+vec2(1.7,4.2); float c = cov(p), s = cov(p+normalize(uSun.xz)*.16);
        float far = smoothstep(.015,.12,e); vec2 q = d.xz/(d.y+.3)*mat2(.8,.6,-.6,.8); float v = smoothstep(.42,.85,fbm(q*vec2(1.1,4.2)+fbm(q*2.)*1.2)); o = vec4(c*far*.95, clamp(1.05-s*.75-c*.18,0.,1.), v*far, 1); }`, uniforms: shared('uSun') }), t);
    U.uCloud.value = t.texture;
    // water: RG slope, B caustic web. Tiles.
    const w = target(256, 256, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); w.texture.wrapS = w.texture.wrapT = THREE.RepeatWrapping;
    pass(raw({ vertexShader: QUAD_V, fragmentShader: COMMON + `in vec2 vUv; out vec4 o; vec2 h2(vec2 p){ p = mod(p,6.); return vec2(hash(p+1.3),hash(p+8.7)); }
      float web(vec2 u){ vec2 p = u*6.+.35*vec2(sin(u.y*12.566),cos(u.x*12.566)), i = floor(p), f = fract(p); float a = 9., b = 9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), r = g+h2(i+g)-f; float d = dot(r,r); if(d < a){ b = a; a = d; } else if(d < b) b = d; } float e = sqrt(b)-sqrt(a); return pow(1.-clamp(e*1.5,0.,1.), 4.); }
      void main(){ vec2 s = vec2(0); for(int i=0;i<14;i++){ float k = float(i); vec2 n = floor(vec2(hash(vec2(k,1.)),hash(vec2(k,2.)))*9.)-4.; if(n==vec2(0)) n = vec2(2,3); float a = 1./(1.+.5*length(n)); s += n*a*cos(6.2831853*(dot(n,vUv)+hash(vec2(k,5.)))); } o = vec4(clamp(s*.055+.5,0.,1.), web(vUv), 1); }` }), w);
    U.uWave.value = w.texture;
  }

  // ---------------------------------------------------------------- probes and rooms
  function planTextures() {
    const src = {}; for (const r of json.rooms) if (r.rects) src[r.id] = r;
    const list = [{ id: 'yard', inf: 1, p: [54, 77, 5.5], out: 1 }, { id: 'front', inf: 1, p: [40, -10, 5.5], out: 1 }, { id: 'oroom', p: [40, 62, 6], lo: [24, 46, -.2], hi: [56, 73.5, 10.2], out: 1 }, { id: 'gym', p: [8, 101, 5.5], lo: [-1, 91, -.2], hi: [17, 112, 10] }, { id: 'court', inf: 1, p: [40, 13, 5.5], out: 1 }];
    const idx = {}, map = new Uint8Array(256 * 256 * 2), cell = (x, y, l, v) => { map[((y + 96) * 256 + x + 64) * 2 + l] = v; }; W.rects = { ground: [], upper: [] };
    for (const [lv, L] of Object.entries(PLAN)) for (const [id, [name, ...rects0]] of Object.entries(L.rooms)) { const s = src[id], rects = s ? s.rects : rects0; rects.forEach(r => W.rects[lv].push({ id, name: (s && s.name) || name, r })); if (SHARED[id]) continue;
      const big = rects.reduce((a, b) => (b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a), all = [0, 1, 2, 3].map(k => (k < 2 ? Math.min : Math.max)(...rects.map(r => r[k]))), ar = rects.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0), bx = ar > .72 * (all[2] - all[0]) * (all[3] - all[1]) ? all : big, top = lv === 'ground' ? 10 : 20.4;
      const p = { id, p: [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, L.z + 5.6], lo: [bx[0] + .22, bx[1] + .22, L.z], hi: [bx[2] - .22, bx[3] - .22, top] };
      if (id === 'living') Object.assign(p, { p: [39, 38.5, 6.5], lo: [24.2, 24.2, 0], hi: [55.8, 45.8, 20] }); if (id === 'kitchen') Object.assign(p, { p: [62, 47.5, 5.8], lo: [56, 41.2, 0], hi: [79.8, 69.8, 10] }); if (id === 'gallery') Object.assign(p, { p: [38, 30.6, 16.4], lo: [24.2, 24.2, 11], hi: [55.8, 45.8, 20] });
      idx[id] = list.length; list.push(p); }
    for (let y = -96; y < 160; y++) for (let x = -64; x < 192; x++) { const f = x >= 24 && x < 56 && y >= -6 && y < 24 ? 4 : y < 36 ? 1 : 0; cell(x, y, 0, x >= 24 && x < 56 && y >= 46 && y < 73.5 ? 2 : x >= -1 && x < 17 && y >= 91 && y < 112 ? 3 : f); cell(x, y, 1, f); }
    for (const [k, lv] of [[0, 'ground'], [1, 'upper']]) for (const { id, r } of W.rects[lv]) for (let y = Math.floor(r[1]); y < r[3]; y++) for (let x = Math.floor(r[0]); x < r[2]; x++) cell(x, y, k, idx[SHARED[id] || id]);
    const rt = new THREE.DataTexture(map, 256, 256, THREE.RGFormat); rt.unpackAlignment = 1; rt.needsUpdate = true; W.trash.push(rt); U.uRooms.value = rt; W.probeOf = idx; ['yard', 'front', 'oroom', 'gym', 'court'].forEach((n, i) => idx[n] = i);
    W.probes = list; W.probeData = new Float32Array(7 * 4 * list.length); list.forEach((p, i) => { const d = W.probeData, k = i * 28, lo = p.lo || [-1, -1, -1], hi = p.hi || [1, 1, 1]; d.set([p.p[0], p.p[2], -p.p[1], p.inf ? 1 : 0, lo[0], lo[2], -hi[1], 0, hi[0], hi[2], -lo[1], 0, 0, 0, 0, .3, 0, 0, 0, .1], k); p.ready = [0, 0]; p.info = [null, null]; });
    W.link = new Set(OPEN.flatMap(([a, b]) => [idx[a] * 100 + idx[b], idx[b] * 100 + idx[a]]));
    for (const [a, b, ax, v] of OPEN) for (const [i, j] of [[idx[a], idx[b]], [idx[b], idx[a]]]) { let k = i * 28 + 20; if (W.probeData[k]) k += 4; if (i === undefined || j === undefined || W.probeData[k]) continue; W.probeData.set([ax === 'x' ? 1 : 2, v, j, 0], k); }
    const pt = new THREE.DataTexture(W.probeData, 7, list.length, THREE.RGBAFormat, THREE.FloatType); pt.needsUpdate = true; W.trash.push(pt); U.uProbes.value = pt;
    W.atlas = [target(A.cols * A.cw, A.rows * A.ch), null]; U.uAtlasD.value = W.atlas[0].texture; U.uAtlasE.value = W.black;
    W.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); W.cube.texture.colorSpace = THREE.NoColorSpace; W.trash.push(W.cube); W.cam6 = new THREE.CubeCamera(.15, 3000, W.cube); W.cam6.coordinateSystem = renderer.coordinateSystem; W.cam6.updateCoordinateSystem();
    W.blur = raw({ vertexShader: QUAD_V, uniforms: { uCube: { value: W.cube.texture }, uBox: { value: new THREE.Vector4() }, uR: { value: 0 } }, fragmentShader: COMMON + `in vec2 vUv; out vec4 o; uniform samplerCube uCube; uniform vec4 uBox; uniform float uR;
      void main(){ vec2 u = (gl_FragCoord.xy-uBox.xy-1.)/(uBox.z-2.); if(u.x < 0.){ u.x = -u.x; u.y = 1.-u.y; } if(u.x > 1.){ u.x = 2.-u.x; u.y = 1.-u.y; } if(u.y < 0.){ u.y = -u.y; u.x = 1.-u.x; } if(u.y > 1.){ u.y = 2.-u.y; u.x = 1.-u.x; } vec3 N = octD(u);
        if(uR < .1){ o = vec4(textureLod(uCube, N, 0.).rgb, 1); return; }
        vec3 T = normalize(cross(abs(N.y) < .9 ? vec3(0,1,0) : vec3(1,0,0), N)), B = cross(N,T), s = vec3(0); float w = 0., a = uR*uR, a2 = a*a;
        for(int i=0;i<48;i++){ float x = (float(i)+.5)/48., y = fract(float(i)*.61803399), ct = sqrt((1.-x)/(1.+(a2-1.)*x)), st = sqrt(1.-ct*ct), ph = 6.2831853*y; vec3 H = T*(st*cos(ph))+B*(st*sin(ph))+N*ct, L = 2.*dot(N,H)*H-N; float nl = dot(N,L); if(nl <= 0.) continue;
          float dd = (ct*ct*(a2-1.)+1.), pdf = a2/(PI*dd*dd)*.25, om = 1./(48.*pdf+1e-4), lod = max(0., .5*log2(om*6.*128.*128./(4.*PI))+.7); s += min(textureLod(uCube, L, lod).rgb, vec3(12.))*nl; w += nl; }
        o = vec4(s/max(w,1e-4), 1); }` });
    // tiny copy for the processor (shared exponent in bytes): drives exposure and the main light direction
    W.tiny = target(32, 16, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    W.tinyMat = raw({ vertexShader: QUAD_V, uniforms: { uCube: { value: W.cube.texture } }, fragmentShader: COMMON + `in vec2 vUv; out vec4 o; uniform samplerCube uCube; void main(){ if(vUv.x > .5){ float a = textureLod(uCube, octD(vec2(vUv.x*2.-1., vUv.y)), 0.).a; o = vec4(a > 5. && a < 11. ? (a-5.)/6. : 0., 0, 0, 1); return; }
      vec3 c = textureLod(uCube, octD(vec2(vUv.x*2., vUv.y)), 3.).rgb; float m = max(max(c.r,c.g),max(c.b,1e-5)), e = ceil(log2(m)); o = vec4(c/exp2(e), (e+128.)/255.); }` });
  }
  const octDir = (u, v) => { u = u * 2 - 1; v = v * 2 - 1; const d = V3(u, 1 - Math.abs(u) - Math.abs(v), v); if (d.y < 0) { const x = d.x, z = d.z; d.x = (1 - Math.abs(z)) * (x >= 0 ? 1 : -1); d.z = (1 - Math.abs(x)) * (z >= 0 ? 1 : -1); } return d.normalize(); };

  // Capture one probe, one small step per frame. e: 0 day, 1 evening. now: do not wait for the card (tests only)
  const frame = () => new Promise(r => { let d = 0; const f = () => { if (!d++) r(); }; requestAnimationFrame(f); setTimeout(f, 90); });
  function* capture(i, e, now) {
    const w = W, gl = renderer.getContext(), p = w.probes[i], [x, y, z] = p.p, cams = w.cam6, eye = V3(x, z, -y), view = { ...viewFrom(x, y, z) };
    const around = f => { const s = [U.uEve.value, U.uCap.value, U.uSpec.value]; U.uEve.value = e; U.uCap.value = 1; U.uSpec.value = 0; const extra = [w.lampMesh, w.ring].filter(Boolean), v = extra.map(m => m.visible); extra.forEach(m => m.visible = false); f(); extra.forEach((m, k) => m.visible = v[k]);[U.uEve.value, U.uCap.value, U.uSpec.value] = s; };
    for (let f = 0; f < 6; f++) { around(() => { cams.position.copy(eye); cams.updateMatrixWorld(true); const c = cams.children[f]; cull(c, view, eye); w.cube.texture.generateMipmaps = f === 5; renderer.setRenderTarget(w.cube, f); renderer.clear(); renderer.render(w.scene, c); renderer.setRenderTarget(null); }); yield; if (W !== w) return; }
    if (!w.atlas[e]) { w.atlas[e] = target(A.cols * A.cw, A.rows * A.ch); U.uAtlasE.value = w.atlas[1].texture; }
    const cx = (i % A.cols) * A.cw, cy = Math.floor(i / A.cols) * A.ch; for (const [lx, ly, n, r] of LEVELS) { const u = w.blur.uniforms; u.uBox.value.set(cx + lx, cy + ly, n, n); u.uR.value = r; pass(w.blur, w.atlas[e], [cx + lx, cy + ly, n, n]); if (n === 64) { yield; if (W !== w) return; } }
    pass(w.tinyMat, w.tiny); const px = new Uint8Array(2048);
    if (now) renderer.readRenderTargetPixels(w.tiny, 0, 0, 32, 16, px); else { const buf = gl.createBuffer(); renderer.setRenderTarget(w.tiny); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 2048, gl.STREAM_READ); gl.readPixels(0, 0, 32, 16, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); renderer.setRenderTarget(null); const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      do { yield; if (W !== w) return; } while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED); gl.deleteSync(sync); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buf); }
    const cells = []; let sum = 0, logs = 0, dir = V3(0, 0, 0), mean = V3(0, 0, 0), wt = 0, warm = 0, ww = 0;
    for (let k = 0; k < 256; k++) { const j = (Math.floor(k / 16) * 32 + k % 16) * 4, m = 2 ** (px[j + 3] - 128) / 255, c = V3(px[j] * m, px[j + 1] * m, px[j + 2] * m), l = Math.min(.2126 * c.x + .7152 * c.y + .0722 * c.z, 6), d = octDir((k % 16 + .5) / 16, (Math.floor(k / 16) + .5) / 16), a = (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z)) ** -3; cells.push([d, l, c, a]); sum += l * a; logs += Math.log(l + 1e-4) * a; dir.addScaledVector(d, l * a); mean.addScaledVector(c, a); wt += a; const q = px[j + 64]; if (q) { warm += (q / 255 * 6 - 3) * a; ww += a; } }
    dir.multiplyScalar(2 / Math.max(sum, 1e-6)); if (dir.length() > .8) dir.setLength(.8); if (p.out && !e) dir.copy(SUN).multiplyScalar(.62); const k = i * 28, D = w.probeData, typical = cells.reduce((q, [, l, , g]) => q + Math.min(l, 2.5 * Math.exp(logs / wt)) * g, 0) / wt; D.set([dir.x, dir.y, dir.z, typical], k + 12 + 4 * e); U.uProbes.value.needsUpdate = true;
    p.ready[e] = 1; p.info[e] = { cells, avg: sum / wt, level: Math.exp(logs / wt), warm: ww > .04 * wt ? warm / ww * Math.LN2 : null, mean: mean.divideScalar(wt) }; if (now) D[k + (e ? 11 : 7)] = 1; else w.ramps.push([k + (e ? 11 : 7), 0]);        // reflections fade in
  }
  const captureNow = (i, e) => { for (const _ of capture(i, e, true)); };
  const captureSoon = async (i, e, ok) => { const w = W; for (const _ of capture(i, e)) { await frame(); if (dead || W !== w || !ok()) return false; } const r = w.ramps.pop(); if (r) { w.probeData[r[0]] = 1; U.uProbes.value.needsUpdate = true; } return true; };
  const probeAt = (x, y, z) => { const v = U.uRooms.value.image.data, k = ((clamp(Math.floor(y), -96, 159) + 96) * 256 + clamp(Math.floor(x), -64, 191) + 64) * 2; return v[k + (z > 10.6 ? 1 : 0)]; };
  // the room you look into through an open passage, or -1
  const ahead = () => { const i = probeAt(me.x, me.y, me.eye + EYE), j = probeAt(me.x - Math.sin(me.yaw) * 7, me.y + Math.cos(me.yaw) * 7, me.eye + EYE); return i !== j && W.link.has(i * 100 + j) ? j : -1; };
  // the list of missing probes; the nearest one is always next
  const missing = () => { const far = ([i]) => { const p = W.probes[i].p; return Math.hypot(p[0] - me.x, p[1] - me.y) + Math.abs(p[2] - me.z - 5) * 3; }; return W.queue.sort((a, b) => far(a) - far(b)).shift(); };
  function planQueue() { W.job = null; W.queue = W.probes.map((p, i) => [i, eveTo]).filter(([i, e]) => !W.probes[i].ready[e]); }
  // bring the geometry that was not drawn yet to the card, a few batches per frame, so that no later step stutters and the download can be forgotten
  function warmUp(n) { const some = W.warm.splice(0, n); for (const m of W.meshes) m.visible = false; for (const m of some) m.visible = true; const l = W.lampMesh; if (l) l.visible = false; renderer.setRenderTarget(W.tiny); renderer.render(W.scene, camera); renderer.setRenderTarget(null); if (!W.warm.length) json.batches = null; }

  // ---------------------------------------------------------------- what can be seen from where
  const zoneAt = (x, y, z) => { if (x < 0 || x > 80 || y < 0 || y > 70) return null; const u = z > 10.6 ? 'u_' : 'g_'; if (x < 24) return u + (y < 32 ? 'w1' : 'w2'); if (x > 56) return u + (y < 34 ? 'e1' : 'e2'); return y > 23.5 && y < 46.5 ? u + 'c' : null; };
  const SEE = { g_w1: 'g_w1 g_w2 g_c g_e2 u_c u_e1', g_w2: 'g_w1 g_w2 g_c g_e2 u_e1 u_e2 u_c', g_c: 'g_w1 g_w2 g_c g_e1 g_e2 u_c u_w1 u_w2 u_e1 u_e2', g_e1: 'g_e1 g_c g_e2 u_c', g_e2: 'g_e1 g_e2 g_c g_w1 g_w2 u_c u_w2', u_w1: 'u_w1 u_w2 u_c u_e1 u_e2 g_c', u_w2: 'u_w1 u_w2 u_c g_c u_e1 u_e2 g_e2', u_c: 'u_w1 u_w2 u_c u_e1 u_e2 g_c g_e2 g_w2', u_e1: 'u_e1 u_e2 u_c u_w1 g_c', u_e2: 'u_e1 u_e2 u_c g_c u_w1 u_w2 g_w1 g_w2' };
  for (const k in SEE) SEE[k] = new Set(SEE[k].split(' '));
  function unpackVis() { // -> W.vis: key -> bit, or nothing when the table does not belong to this house
    W.vis = null; if (!VIS) return; const have = new Map(), ix = new Map(); for (const b of json.batches) { const k = `${b.mat}|${b.zone}|${b.lm >= 0 ? 1 : 0}`; have.set(k, (have.get(k) || 0) + b.t / 3); }
    let n = 0, fit = 0; for (const part of VIS.keys.split(';')) { const [m, l] = part.split(':'); for (const q of l.split(',')) { const k = `${m}|${ZONES[parseInt(q[0], 16)]}|${q[1]}`, t = parseInt(q.slice(2), 36), i = n++; if (Math.abs((have.get(k) || 0) - t) <= 2 + t * .02) { ix.set(k, i); fit++; } } }
    if (fit < n * .7) { console.warn(`walk.js: the visibility table fits only ${fit} of ${n} parts, run vis.py again`); return; } const raw = atob(VIS.bits), bits = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bits[i] = raw.charCodeAt(i); W.vis = { ix, bits, row: Math.ceil(n / 8), rooms: new Map(VIS.rooms.split(' ').map((id, i) => [id, i])) }; }
  let vkey = '', vlast = null;
  function viewFrom(x, y, eye) { // eye height in, {bits, zone} out
    const up = eye - EYE > 9, k = `${Math.floor(x * 4)},${Math.floor(y * 4)},${up}`; if (k === vkey && vlast.w === W) return vlast; const v = { w: W, at: -1, zone: null }, z = zoneAt(x, y, eye); v.zone = z && SEE[z]; let id = null;
    for (const { id: i, r } of W.rects[up ? 'upper' : 'ground']) if (x >= r[0] && x < r[2] && y >= r[1] && y < r[3]) { id = i; break; }
    if (W.vis) { let i; if (id) i = W.vis.rooms.get(id); else { const a = Math.floor((x + 12) / 12), b = Math.floor((y + 46) / 12); if (a >= 0 && a < 11 && b >= 0 && b < 14) i = VIS.cells[b * 11 + a]; } if (i >= 0) v.at = i * W.vis.row; } vkey = k; return vlast = v; }
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  function cull(cam, view, eye = cam.position) { cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, pm.copy(cam.matrixWorld).invert()); frustum.setFromProjectionMatrix(pm); const s = view.zone, at = view.at, B = W.vis && W.vis.bits; let n = 0;
    for (const m of W.meshes) { const u = m.userData; let v; if (at >= 0 && u.vis >= 0) v = B[at + (u.vis >> 3)] & (128 >> (u.vis & 7)); else v = !(s && u.zone[1] === '_' && u.zone[0] !== 'y' && !s.has(u.zone)); if (m.visible = !!v && frustum.intersectsBox(u.box)) { u.near = u.box.distanceToPoint(eye); n++; } } return n; }

  // ---------------------------------------------------------------- sky, far ground, lamp halos, tap marker
  function outdoors() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3)); W.trash.push(g);
    const m = raw({ depthWrite: false, uniforms: { ...airy(true), ...shared('uCap', 'uGam', 'uCloud', 'uSun', 'uEve', 'uTime', 'uSkyDay', 'uSkyEve') }, vertexShader: `in vec3 position; uniform mat4 projectionMatrix, viewMatrix; out vec3 vD; void main(){ vec4 p = inverse(projectionMatrix)*vec4(position.xy,1.,1.); vD = transpose(mat3(viewMatrix))*(p.xyz/p.w); gl_Position = vec4(position.xy, .9999999, 1.); }`, fragmentShader: COMMON + TONE + SKY + `in vec3 vD; out vec4 o; void main(){ o = show(sky(normalize(vD), 1.-uCap), 1.); }` });
    const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = 2; W.scene.add(s); W.sky = s;
    // meadow beyond the fence
    const [a, b, c, d] = json.lot || [-14, -48, 114, 122], F = 2600, z = -1.3, q = (x0, y0, x1, y1) => [x0, z, -y0, x1, z, -y0, x1, z, -y1, x0, z, -y0, x1, z, -y1, x0, z, -y1], gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...q(-F, -F, F, b), ...q(-F, d, F, F), ...q(-F, b, a, d), ...q(c, b, F, d)]), 3)); W.trash.push(gg);
    const gm = raw({ uniforms: { ...airy(true), ...shared('uCap', 'uGam', 'uEve', 'uSkyDay', 'uSkyEve', 'uHazeD', 'uHazeE') }, vertexShader: `in vec3 position; uniform mat4 projectionMatrix, viewMatrix; out vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: COMMON + TONE + `in vec3 vW; out vec4 o; uniform float uEve, uSkyDay, uSkyEve; uniform vec3 uHazeD, uHazeE, cameraPosition; void main(){ float d = length(vW-cameraPosition), n = vnoise(vW.xz*.05)*.6+vnoise(vW.xz*.4)*.4; vec3 c = mix(vec3(.17,.23,.08),vec3(.30,.31,.12),n); c = c*mix(1.45*uSkyDay,.30*uSkyEve,uEve); c = mix(c, mix(vec3(.72,.82,.88)*uSkyDay, uHazeE*uSkyEve*.8, uEve), 1.-exp(-d*.0011)); o = show(c,1.); }` });
    const gr = new THREE.Mesh(gg, gm); gr.frustumCulled = false; gr.matrixAutoUpdate = false; gr.renderOrder = 1; W.scene.add(gr);
  }
  function lampGlow() {
    /* a lamp that also burns by day is listed twice */ const seen = new Map(); for (const l of json.lamps || []) { const k = l.p.map(v => v.toFixed(1)).join(), o = seen.get(k); if (o) o.power += l.power; else seen.set(k, { ...l }); } const L = [...seen.values()]; if (!L.length) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const p = new Float32Array(L.length * 4), c = new Float32Array(L.length * 3), col = new THREE.Color();
    L.forEach((l, i) => { col.setStyle(l.color || '#ffd2a0', THREE.LinearSRGBColorSpace); p.set([l.p[0], l.p[2], -l.p[1], clamp(.7 + .75 * Math.sqrt(l.power), .6, 2.6)], i * 4); c.set([1, Math.min(.72, (col.g / col.r) ** 2), Math.min(.42, (col.b / col.r) ** 2)], i * 3); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = L.length; W.trash.push(g);
    const m = raw({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: shared('uEve', 'uExp'), vertexShader: `in vec3 position; in vec4 aP; in vec3 aC; uniform mat4 projectionMatrix, viewMatrix; out vec2 vU; out vec3 vC; out float vD; void main(){ vU = position.xy; vC = aC; vec4 v = viewMatrix*vec4(aP.xyz,1.); vD = -v.z; v.xy += position.xy*aP.w*1.7; v.z += .25; gl_Position = projectionMatrix*v; }`,
      fragmentShader: COMMON + `in vec2 vU; in vec3 vC; in float vD; out vec4 o; uniform float uEve; uniform vec3 uExp; void main(){ float r = length(vU), a = max(0.,1.-r); a = a*a*a*.34+pow(max(0.,1.-r*2.2),3.)*.18; float f = min(1., uExp.y*.12)*smoothstep(.6,2.5,vD); o = vec4(vC*a*uEve*f, 0.); }` });
    const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = 20; s.visible = false; W.scene.add(s); W.lampMesh = s;
  }
  function marker() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); W.trash.push(g);
    const m = raw({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uG: { value: 1 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `in vec3 position; uniform mat4 projectionMatrix, modelViewMatrix; out vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: COMMON + `in vec2 vU; out vec4 o; uniform float uA, uG; void main(){ float r = length(vU), w = fwidth(r)*1.2+.012, a = smoothstep(.09+w,.09-w,abs(r-.62*uG)-.0)*.9+smoothstep(.62*uG,.0,r)*.22; a *= uA; o = vec4(vec3(1.,.97,.9)*a, a); }` });
    const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.visible = false; s.renderOrder = 15; W.scene.add(s); W.ring = s; W.ringA = 0;
  }
  const mark = p => { if (!p) return; W.ring.position.set(p.x, p.z + .06, -p.y); W.ring.updateMatrix(); W.ring.updateMatrixWorld(true); W.ringA = 1; W.ringT = 0; };

  // ---------------------------------------------------------------- walking
  const placeAt = () => { const lv = me.z > 9 ? 'upper' : 'ground'; for (const q of W.rects[lv]) { const r = q.r; if (me.x >= r[0] && me.x < r[2] && me.y >= r[1] && me.y < r[3]) return q; } for (const [id, name, r] of YARD) if (me.x >= r[0] && me.x < r[2] && me.y >= r[1] && me.y < r[3]) { const s = json.rooms.find(o => o.id === id); return { id, name: s ? s.name : name }; } return { id: 'yard', name: 'Garden' }; };
  function tellRoom() { const q = placeAt(); if (!room || room.id !== q.id) { room = q; onRoom && onRoom(q.name, q.id); } }
  function put(x, y, z, yaw) { const k = nav.nodeNear(x, y, z, 6), f = nav.floorAt(x, y, z + STEP); if (f !== null && !nav.hits(x, y, f)) { me.x = x; me.y = y; me.z = f; } else if (k >= 0) { const p = nav.at(k); me.x = p.x; me.y = p.y; me.z = p.z; } else { me.x = x; me.y = y; me.z = z; } me.eye = me.z; if (yaw !== undefined && yaw !== null) me.yaw = yaw; me.pitch = -.03; me.vx = me.vy = me.wy = me.wp = 0; me.path = null; }
  function walk(dt) {
    // look: arrow keys / Q E turn, a drag leaves a little momentum
    const turn = (keys.has('q') || keys.has('arrowleft') ? 1 : 0) - (keys.has('e') || keys.has('arrowright') ? 1 : 0); if (turn) me.wy += (turn * 1.7 - me.wy) * (1 - Math.exp(-dt * 10));
    if (!drag || drag.moved < 2) { me.yaw += me.wy * dt; me.pitch += me.wp * dt; const k = Math.exp(-dt * (calm ? 60 : 7)); if (!turn) me.wy *= k; me.wp *= k; } me.pitch = clamp(me.pitch, -1.25, 1.2);
    let r = stick.x + (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), f = stick.y + (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), m = Math.hypot(r, f); if (m > 1) { r /= m; f /= m; m = 1; }
    let gx = 0, gy = 0, sp = SPEED * (keys.has('shift') ? 1.9 : 1); const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
    if (m > .04) { me.path = null; W.ringA = Math.min(W.ringA, .4); gx = (c * r - s * f) * sp; gy = (s * r + c * f) * sp; }
    else if (me.path && me.path.length) { let p = me.path[0], dx = p.x - me.x, dy = p.y - me.y, d = Math.hypot(dx, dy); while (d < .3 && me.path.length > 1) { me.path.shift(); p = me.path[0]; dx = p.x - me.x; dy = p.y - me.y; d = Math.hypot(dx, dy); }
      let left = d; for (let i = 1; i < me.path.length; i++) left += Math.hypot(me.path[i].x - me.path[i - 1].x, me.path[i].y - me.path[i - 1].y);
      if (d < .12) { me.path = null; } else { sp *= left > 14 ? 1.35 : 1; sp *= clamp(left / 1.6, .22, 1); gx = dx / d * sp; gy = dy / d * sp;
        if (left > 3 && !drag) { const want = Math.atan2(-dx, dy); let e = wrap(want - me.yaw); if (Math.abs(e) > .5) me.yaw += (Math.abs(e) - .5) * Math.sign(e) * (1 - Math.exp(-dt * 1.6)); } } }
    const k = 1 - Math.exp(-dt * (gx || gy ? 8 : 11)); me.vx += (gx - me.vx) * k; me.vy += (gy - me.vy) * k; const v = Math.hypot(me.vx, me.vy);
    if (v > .02) { const x = me.x, y = me.y; nav.move(me, me.vx * dt, me.vy * dt); const went = Math.hypot(me.x - x, me.y - y); if (went < v * dt * .5) { me.vx = lerp(me.vx, (me.x - x) / dt, .5); me.vy = lerp(me.vy, (me.y - y) / dt, .5); } if (me.path) { me.stuck = went < sp * dt * .12 ? me.stuck + dt : 0; if (me.stuck > .7) { me.path = null; me.stuck = 0; } } } else me.vx = me.vy = 0;
    me.eye += (me.z - me.eye) * (1 - Math.exp(-dt * 11)); return v > .02 || Math.abs(me.wy) > .004 || Math.abs(me.wp) > .004;
  }

  // ---------------------------------------------------------------- eyes: exposure follows what is in view
  // First guess from the probe of the room (light around you, weighted to where you look), then corrected by what the picture really shows.
  const curve = x => { const v = clamp((Math.log2(Math.max(x, 1e-6)) + 12.47393) / 16.5, 0, 1); return 1.07 * Math.max(0, 15.5 * v ** 6 - 40.14 * v ** 5 + 31.96 * v ** 4 - 6.868 * v ** 3 + .4298 * v * v + .1191 * v - .00232) ** 1.28; };
  const unCurve = new Float32Array(256); { let x = 1e-3; for (let i = 0; i < 256; i++) { while (curve(x) < i / 255 && x < 12) x *= 1.01; unCurve[i] = Math.log(x); } }
  const ROWS = [.14, .28, .40, .50, .60, .72, .86], RW = [.6, .9, 1.2, 1.3, 1.2, .9, .6], GAM = 1.28; let meter = 1, shot = null, mtick = 0;
  const target0 = (e, out) => lerp(lerp(.40, .185, out), lerp(.235, .08, out), e);
  function weigh(px, w, used) { let a = 0, n = 0; const st = Math.max(1, Math.floor(w / 90)) * 4, hold = .85 * (1 - openAir()); for (let r = 0; r < ROWS.length; r++) for (let i = 0; i < w * 4; i += st) { const k = r * w * 4 + i, y = .2126 * px[k] + .7152 * px[k + 1] + .0722 * px[k + 2], c = 1 - .55 * Math.abs(i / (w * 2) - 1), g = c * RW[r] * (1 - hold * clamp((y - 190) / 50, 0, 1)); a += y * g; n += g; } const mean = 255 * 1.07 * Math.pow(a / n / 255 / 1.07, GAM / U.uGam.value); return Math.exp(unCurve[clamp(Math.round(mean), 3, 250)]) / used; }   // mean light of the picture, before exposure
  let inGym = false;      // a room, though its walls belong to the garden
  const openAir = () => { const p = W.probes[probeAt(me.x, me.y, me.eye + EYE)]; inGym = p.id === 'gym'; return p.id === 'oroom' ? .35 : p.out && !inGym ? 1 : 0; };
  function readNow() { const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * 4 * ROWS.length); ROWS.forEach((r, i) => gl.readPixels(0, Math.floor(h * r), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer, i * w * 4, w * 4))); return weigh(px, w, expo.y); }
  function readLater() { // never waits for the graphics card
    const gl = renderer.getContext(); if (shot) { const q = gl.clientWaitSync(shot.sync, 0, 0); if (q === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(shot.sync); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shot.buf); const px = new Uint8Array(shot.w * 4 * ROWS.length); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(shot.buf); if (shot.fade > .98) meter = weigh(px, shot.w, shot.used); shot = null; return; }
    if (fade < .99 || ++mtick % 10) return; const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * 4 * ROWS.length, gl.STREAM_READ); ROWS.forEach((r, i) => gl.readPixels(0, Math.floor(h * r), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, i * w * 4)); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); shot = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), buf, w, used: expo.y, fade }; gl.flush(); }
  function aim() { // where the eye wants to be: exposure per colour channel
    const e = U.uEve.value, mean = V3(0, 0, 0), dir = V3(0, 0, -1).applyEuler(camera.rotation), pr = W.probes[probeAt(me.x, me.y, me.eye + EYE)]; let w = 0, sl = 0;
    for (const k of [0, 1]) { const we = k ? e : 1 - e, I = pr.info[k]; if (!I || we <= 0) continue; for (const [d, l, c, a] of I.cells) { const g = (.10 + Math.max(0, d.dot(dir)) ** 4) * we * a; w += g; sl += g * Math.log(l + .004); mean.addScaledVector(c, g / (l + .02)); } }
    const out = openAir(), key = target0(e, out), guess = w ? key / Math.exp(sl / w) : key / meter, k = roomDay(), P0 = pr.info[0], P1 = k ? (W.probes[ahead()] || { info: [] }).info[0] : null, both = f => P1 && f(P1) != null ? P0 && f(P0) != null ? lerp(f(P0), f(P1), .65) : f(P1) : P0 ? f(P0) : null, lv = both(q => q.level) || 0, seen = guess ** .3 * (key / meter) ** .7, t = clamp(k && lv ? Math.exp(lerp(Math.log(seen), .65 * Math.log(.68 / lv) + .35 * Math.log(.62 / meter), k)) : seen, .1, 24); if (!w) return V3(t, t, t);
    const ad = lerp(lerp(.80, .16, out), lerp(.60, .20, out), e) / 2, rb = clamp(mean.x / Math.max(mean.z, 1e-4), .2, 9), g = clamp(mean.y / Math.max(Math.sqrt(mean.x * mean.z), 1e-4), .5, 2);   // white balance: along warm-cool, hardly along green
    const b0 = -ad * Math.log(rb), wm = both(q => q.warm), bal = k && wm != null ? lerp(b0, -.5 * (wm > 0 ? .86 : 1) * clamp(wm, -1.2, 1.6), k) : b0;      // rooms by day: by the light on the white walls, a little of its warmth stays
    return V3(t * Math.exp(bal) * 1.025, t * g ** -.4, t * Math.exp(-bal) * .96); }
  let rd = 0; const roomDay = () => rd, pullTo = () => .09 * (rd = (1 - openAir()) * (1 - U.uEve.value)), gamTo = () => GAM + .14 * (1 - openAir()) * (1 - U.uEve.value);      // rooms by day: hold the garden back, a touch more contrast
  function exposure(dt, snap) {
    const pull = pullTo(), gam = gamTo(); if (snap) { U.uGam.value = gam; expo.set(1, 1, 1).multiplyScalar(target0(U.uEve.value, openAir()) / .3); U.uPull.value = pull; const f = fade; fade = 1; for (let i = 0; i < 4; i++) { render(); meter = readNow(); expo.copy(aim()); } fade = f; mtick = 0; return; }
    readLater(); { const k = 1 - Math.exp(-dt * 2); U.uPull.value += (pull - U.uPull.value) * k; U.uGam.value += (gam - U.uGam.value) * k; } const to = aim(); for (const a of ['x', 'y', 'z']) { const d = Math.log(to[a] / expo[a]); expo[a] *= Math.exp(d * (1 - Math.exp(-dt * (d < 0 ? 3 : 1.7)))); }
  }

  // the same behind black, one try per frame
  async function settle(ok) { U.uPull.value = pullTo(); U.uGam.value = gamTo(); expo.set(1, 1, 1).multiplyScalar(target0(U.uEve.value, openAir()) / .3); for (let i = 0; i < 4; i++) { fade = 1; render(); meter = readNow(); expo.copy(aim()); fade = 0; renderer.clear(); await frame(); if (dead || !W || !ok()) return false; } mtick = 0; return true; }

  // ---------------------------------------------------------------- frame
  const stats = { n: 0, t: 0, slow: 0, fast: 0, since: 0, ups: 0 };
  function size() { const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; const v = camera.aspect < 1 ? clamp(2 * Math.atan(Math.tan(25 * D2R) / camera.aspect) / D2R, 60, 86) : clamp(2 * Math.atan(Math.tan(43 * D2R) / camera.aspect) / D2R, 46, 66); camera.fov = v; camera.updateProjectionMatrix(); }
  function render() {
    camera.position.set(me.x, me.eye + EYE, -me.y); camera.rotation.set(me.pitch, me.yaw, 0); camera.updateMatrixWorld(true); U.uExp.value.copy(expo).multiplyScalar(Math.max(fade * fade, 1e-5)); U.uUnit.value.set(1 / expo.x, 1 / expo.y, 1 / expo.z);
    { const x = U.uExp.value, y = U.uExpO.value, k = inGym ? 0 : roomDay(), g = x.y * lerp(1, .72, k); y.set(lerp(x.x, g * (x.x / x.y) ** .45, k), lerp(x.y, g, k), lerp(x.z, g * (x.z / x.y) ** .45, k)); U.uPullO.value = U.uPull.value * 3; } if (W.lampMesh) W.lampMesh.visible = U.uEve.value > 0;
    renderer.info.reset(); const view = viewFrom(me.x, me.y, me.eye + EYE); W.drawn = cull(camera, view); if (W.mirrors.length && mirrors()) W.drawn = cull(camera, view); renderer.setRenderTarget(null); renderer.render(W.scene, camera);
  }
  function tick(t) {
    raf = 0; if (dead || !active || !W || !W.live) return; raf = requestAnimationFrame(tick); const dt = Math.min(.05, Math.max(.001, (t - last) / 1000)), real = t - last; last = t; U.uTime.value = calm ? 3 : U.uTime.value + dt;
    const moving = walk(dt) || drag; idle = moving ? 0 : idle + dt; tellRoom();
    if (eveT < 1) { eveT = Math.min(1, eveT + dt / 1.2); const s = eveT * eveT * (3 - 2 * eveT); U.uEve.value = lerp(eveFrom, eveTo, s); }
    if (fade !== fadeTo) fade = fadeTo > fade ? Math.min(fadeTo, fade + dt * 3.2) : Math.max(fadeTo, fade - dt * 7); if (W.ringA > 0) { W.ringT += dt; W.ringA = me.path ? Math.min(1, W.ringA) : W.ringA - dt * 2.5; W.ring.visible = W.ringA > 0; W.ring.material.uniforms.uA.value = clamp(W.ringA, 0, 1) * .85; W.ring.material.uniforms.uG.value = 1 - .35 * Math.exp(-W.ringT * 6); }
    if (idle > 4 && (stats.skip = !stats.skip) && !W.queue.length && !W.job && eveT >= 1 && fade === fadeTo) return;                 // standing still: half the frames, cooler phone
    if (fade === 0 && fadeTo === 0) return;                                                                                            // black: a jump is being prepared
    if (W.ramps.length) { for (const q of W.ramps) W.probeData[q[0]] = q[1] = Math.min(1, q[1] + dt * 2.2); W.ramps = W.ramps.filter(q => q[1] < 1); U.uProbes.value.needsUpdate = true; }
    let extra = true; if (W.warm.length) warmUp(6); else if (!W.hold && idle > .3 && eveT >= 1 && fade === fadeTo && (W.job || W.queue.length)) { if (!W.job) W.job = capture(...missing()); if (W.job.next().done) W.job = null; } else extra = false;   // reflections of other rooms only while the person stands still, one small step per frame
    render(); exposure(dt);
    // keep it smooth: lower the resolution when frames are slow, try again later
    if (real < 200 && idle < 4 && !extra) { stats.n++; stats.t += real; stats.since += real; if (stats.n >= 45) { const a = stats.t / stats.n; onStats && onStats({ fps: Math.round(1000 / a), ratio: +ratio.toFixed(2), drawn: W.drawn, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, probes: W.probes.filter(p => p.ready[eveTo]).length });
      if (a > 21 && ratio > 1) { ratio = Math.max(1, ratio * .84); size(); stats.since = 0; } else if (a < 17.6 && ratio < maxRatio && stats.since > 9000 && stats.ups < 2) { ratio = Math.min(maxRatio, ratio * 1.12); stats.ups++; stats.since = 0; size(); } stats.n = stats.t = 0; } }
  }
  const wake = () => { if (!raf && active && W && W.live && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  // ---------------------------------------------------------------- input
  let drag = null; const on = [], listen = (o, e, f, p) => { o.addEventListener(e, f, p); on.push(() => o.removeEventListener(e, f, p)); };
  canvas.style.touchAction = 'none'; canvas.style.userSelect = canvas.style.webkitUserSelect = 'none'; canvas.style.outline = 'none'; if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  const look = (dx, dy) => { const k = camera.fov * D2R / (canvas.clientHeight || 1) * 1.35; me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -1.25, 1.2); return k; };
  listen(canvas, 'pointerdown', e => { if (!active || drag || (e.button && e.pointerType === 'mouse')) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, lt: e.timeStamp, moved: 0 }; me.wy = me.wp = 0; try { canvas.setPointerCapture(e.pointerId); } catch { } canvas.focus({ preventScroll: true }); });
  listen(canvas, 'pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const n = e.timeStamp, dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(4, n - drag.lt) / 1000; drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0)); if (drag.moved < 5) return; const k = look(dx, dy); me.wy = lerp(me.wy, dx * k / dt, .4); me.wp = lerp(me.wp, dy * k / dt, .4); drag.x = e.clientX; drag.y = e.clientY; drag.lt = n; });
  const up = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag, n = e.timeStamp; drag = null; if (n - d.lt > 70 || calm) me.wy = me.wp = 0; me.wy = clamp(me.wy, -3.2, 3.2); me.wp = clamp(me.wp, -2, 2); if (e.type === 'pointerup' && d.moved < 7 && n - d.t < 420) tap(e.clientX, e.clientY); };
  listen(canvas, 'pointerup', up); listen(canvas, 'pointercancel', up); listen(canvas, 'gesturestart', e => e.preventDefault()); listen(canvas, 'dblclick', e => e.preventDefault()); listen(canvas, 'contextmenu', e => e.preventDefault());
  const WALKKEYS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);
  listen(window, 'keydown', e => { if (!active || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return; const k = e.key.toLowerCase(); if (WALKKEYS.has(k)) { keys.add(k); if (k !== 'shift') e.preventDefault(); } }); listen(window, 'keyup', e => keys.delete(e.key.toLowerCase())); listen(window, 'blur', () => keys.clear());
  function tap(cx, cy) { if (!nav || !W.live) return null; const r = canvas.getBoundingClientRect(), v = V3((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, .5).unproject(camera).sub(camera.position).normalize(), h = nav.pick({ x: me.x, y: me.y, z: me.eye + EYE }, { x: v.x, y: -v.z, z: v.y }); if (!h) return null;
    let q = h; if (!h.floor) { const f = nav.floorAt(h.x - v.x, h.y + v.z, h.z + 1.5); if (f === null) return null; q = { x: h.x - v.x * .8, y: h.y + v.z * .8, z: f }; } const p = nav.path(me, q); if (!p || !p.length) return null; me.path = p; me.stuck = 0; mark(p[p.length - 1]); wake(); return p; }

  const ro = new ResizeObserver(() => { if (W && W.live) { size(); render(); } }); ro.observe(canvas);
  listen(document, 'visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; keys.clear(); } else wake(); });
  // a lost graphics context: forget everything on the card and load it again from the browser cache
  listen(canvas, 'webglcontextlost', e => { e.preventDefault(); shot = null; if (W) W.live = false; cancelAnimationFrame(raf); raf = 0; });
  listen(canvas, 'webglcontextrestored', async () => { if (dead) return; const m = mode; fade = 0; await load(); if (m === 'eve') await eveningLight(); await begin(); });

  async function begin() {
    const e0 = eveTo; size(); W.scene.updateMatrixWorld(true); U.uEve.value = eveTo; eveT = 1; if (eveTo) await eveningLight();
    for (const m of W.meshes) m.visible = true; if (W.lampMesh) W.lampMesh.visible = true; await renderer.compileAsync(W.scene, camera).catch(() => { });
    const i = probeAt(me.x, me.y, me.z + 5); let n = 0; if (!await captureSoon(i, eveTo, () => { prog('reflections', Math.min(1, ++n / 12)); return true; })) return;      // only the reflections of this place; the rest follow while the person looks around
    fade = 0; if (!await settle(() => true)) return; planQueue(); W.warm = W.meshes.slice(); fadeTo = 1; W.live = true; tellRoom(); onProgress && onProgress(1, 'ready'); wake(); W.norms(); if (eveTo !== e0) { const m = mode; eveTo = e0; api.setMode(m); }
  }

  // ---------------------------------------------------------------- public
  let trip = 0;
  const api = {
    get rooms() { return json ? json.rooms : []; },
    async goTo(q) {
      const s = typeof q === 'string' ? json.rooms.find(r => r.id === q) || spot(q) : q; if (!s || !W.live) return false; const id = ++trip, w = W, ok = () => id === trip && W === w && !dead, lv = s.level === 'upper' || s.level === 1, z = s.z ?? (lv ? 11 : 0);
      fadeTo = 0; W.hold++; try { wake(); if (active) for (let i = 0; i < 30 && fade > 0; i++) { await frame(); if (!ok()) return false; } fade = 0; put(s.x, s.y, z, s.yaw); tellRoom(); W.job = null; for (const i of [probeAt(me.x, me.y, me.z + 5), ahead()]) if (i >= 0 && !W.probes[i].ready[eveTo] && !await captureSoon(i, eveTo, ok)) return false; if (!await settle(ok)) return false; planQueue(); fadeTo = 1; idle = 0; if (!active) { fade = 1; render(); } wake(); return true; } finally { w.hold--; } },
    async setMode(m) {
      const to = m === 'eve' ? 1 : 0; if (to === eveTo) return; const from = eveTo; mode = to ? 'eve' : 'day'; eveTo = to; if (!W || !W.live) return; const w = W, ok = () => eveTo === to && W === w && !dead; w.hold++;
      try { if (to) await eveningLight(); if (!ok()) return; W.job = null; W.queue = []; const i = probeAt(me.x, me.y, me.z + 5); if (!W.probes[i].ready[to] && !await captureSoon(i, to, ok)) return; eveFrom = U.uEve.value; eveT = 0; planQueue(); idle = 0; wake(); } catch (e) { console.warn('evening light', e); if (eveTo === to) { eveTo = from; mode = from ? 'eve' : 'day'; W.eveLm = null; } } finally { w.hold--; } },
    get mode() { return mode; },
    setActive(v) { active = !!v; if (!active) { cancelAnimationFrame(raf); raf = 0; stick.x = stick.y = 0; keys.clear(); drag = null; me.path = null; me.vx = me.vy = me.wy = me.wp = 0; } else wake(); },
    setStick(x, y) { stick.x = clamp(x || 0, -1, 1); stick.y = clamp(y || 0, -1, 1); idle = 0; wake(); },      // x right, y forward
    look(dx, dy) { look(dx, dy); idle = 0; wake(); },                                                          // pixels, like a drag
    walkTo(x, y, level) { const z = level === 'upper' || level === 1 ? 11 : level === undefined ? me.z : 0, p = nav.path(me, { x, y, z }); if (p) { me.path = p; me.stuck = 0; mark(p[p.length - 1]); wake(); } return !!p; },
    position() { return { x: me.x, y: me.y, z: me.z, level: me.x >= 0 && me.x <= 80 && me.y >= 0 && me.y <= 70 ? (me.z > 9 ? 'upper' : 'ground') : 'yard', yaw: wrap(me.yaw), room: room && room.id }; },
    dispose() { dead = true; cancelAnimationFrame(raf); on.forEach(f => f()); ro.disconnect(); W && W.trash.forEach(t => t.dispose()); quadGeo.dispose(); renderer.dispose(); },
    // for tests: one frame at a given moment
    _step(dt = 0, n = 1) { for (let i = 0; i < n; i++) { walk(dt); U.uTime.value += dt; } tellRoom(); render(); exposure(dt); }, _snap() { while (W.queue.length) captureNow(...W.queue.shift()); fade = fadeTo = 1; U.uEve.value = eveTo; eveT = 1; exposure(0, true); render(); }, _me: me, _tap: tap, get _w() { return W; }, get _nav() { return nav; }, _u: U, _renderer: renderer, _camera: camera
  };
  function spot(id) { for (const lv of ['ground', 'upper']) for (const q of W.rects[lv]) if (q.id === id) return { x: (q.r[0] + q.r[2]) / 2, y: (q.r[1] + q.r[3]) / 2, level: lv, yaw: 0 }; const y = YARD.find(o => o[0] === id); return y && { x: (y[2][0] + y[2][2]) / 2, y: (y[2][1] + y[2][3]) / 2, level: 'yard', z: 0, yaw: 0 }; }

  await load(); if (dead) return api;
  const f = (typeof first === 'string' ? json.rooms.find(r => r.id === first) || spot(first) : first) || json.rooms.find(r => r.id === 'living') || json.rooms[0] || { x: 40, y: 38, z: 0, yaw: 0 }; put(f.x, f.y, f.z ?? (f.level === 'upper' ? 11 : 0), f.yaw || 0);
  await begin(); onReady && onReady(api); return api;
}
