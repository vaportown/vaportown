// A material has one stable index in the profile, cloth solver and
// rendering paths. Warp and weft are distinct in the sewn piece frame.
export type Textile={
  sample?:number;
  density:number;thickness:number;warp:number;weft:number;bias:number;flexion:number;
  drag:number;friction:number;loss:number;
};

type Fabric={
  name:string;base:number;
  roughness:number;loft:number;flex:number;
  sheen:number;sheenRoughness:number;anisotropy:number;rotation:number;normal:number;
  tile:number;height:number;response:Textile;
};

// The base index selects the closest lining or weave family. Density
// uses kg/m². Thickness, texture width and peak-to-valley relief are in
// metres. The stretch denim, ponte, rib, interlock and swim knit densities
// follow individual swatches in Wang, O’Brien & Ramamoorthi (2011).
// https://jamesobrien.com/papers/Wang-DDE-2011-08/material_parameters.pdf
// Elasticity, drag, damping, friction and optical finish are estimates
// for these reduced grids. They do not reproduce the paper’s nonlinear
// constitutive model or certify the response of a retail fabric.
// Chiffon and organza occupy different drape regimes even at similar
// weights. Silk ranges informed by the KES measurements and garment
// comparisons in the Hanbok study below. The bend length under
// self-weight scales with the cube root of stiffness over weight.
// https://doi.org/10.1186/s40691-024-00388-6
// https://doi.org/10.4188/jte1955.22.67
// Lamé and chainmail are effective sheets at the panel resolution.
export const fabrics:Fabric[]=[
  {base:0,name:"Cotton",roughness:.89,loft:1,flex:.7,sheen:.19,sheenRoughness:.83,anisotropy:.11,rotation:0,normal:.65,
    tile:.028,height:.00023,response:{thickness:0.00045,density:.166,warp:1420,weft:920,bias:65,flexion:1.1,drag:1.14,friction:.45,loss:1.4}},
  {base:1,name:"Satin",roughness:.32,loft:.65,flex:.42,sheen:.43,sheenRoughness:.32,anisotropy:.77,rotation:0,normal:.38,
    tile:.022,height:.000091,response:{thickness:0.000247,density:.107,warp:1080,weft:740,bias:24,flexion:.38,drag:1.25,friction:.19,loss:.92}},
  {base:2,name:"Sport mesh",roughness:.76,loft:1.22,flex:1,sheen:.24,sheenRoughness:.7,anisotropy:.14,rotation:0,normal:.52,
    tile:.036,height:.00032,response:{thickness:0.000739,density:.124,warp:360,weft:240,bias:18,flexion:.46,drag:.39,friction:.47,loss:1.81}},
  {base:3,name:"Sheer voile",roughness:.48,loft:1.38,flex:1.3,sheen:.27,sheenRoughness:.48,anisotropy:.67,rotation:0,normal:.33,
    tile:.031,height:.000086,response:{thickness:0.000174,density:.064,warp:680,weft:460,bias:12,flexion:.17,drag:.88,friction:.24,loss:.8}},
  {base:4,name:"Twill",roughness:.83,loft:1.17,flex:.48,sheen:.18,sheenRoughness:.8,anisotropy:.28,rotation:.78,normal:.83,
    tile:.029,height:.00031,response:{thickness:0.000613,density:.302,warp:3100,weft:2330,bias:132,flexion:6.5,drag:1.21,friction:.6,loss:1.98}},
  {base:5,name:"Linen",roughness:.94,loft:1.05,flex:.93,sheen:.135,sheenRoughness:.73,anisotropy:.25,rotation:0,normal:.73,
    tile:.037,height:.00039,response:{thickness:0.000483,density:.161,warp:1850,weft:1210,bias:47,flexion:2.5,drag:1.08,friction:.42,loss:1.1}},
  {base:6,name:"Ripstop",roughness:.54,loft:1.29,flex:.54,sheen:.09,sheenRoughness:.5,anisotropy:.23,rotation:0,normal:.5,
    tile:.0256,height:.00038,response:{thickness:0.000287,density:.128,warp:2730,weft:2470,bias:97,flexion:3.1,drag:1.29,friction:.33,loss:1.02}},
  {base:7,name:"Wool",roughness:.98,loft:1.42,flex:.35,sheen:.48,sheenRoughness:.93,anisotropy:.08,rotation:0,normal:.9,
    tile:.046,height:.00045,response:{thickness:0.00141,density:.39,warp:1590,weft:1170,bias:108,flexion:9.2,drag:.99,friction:.67,loss:2.32}},
  {base:8,name:"Stretch denim",roughness:.9,loft:1.18,flex:.38,sheen:.16,sheenRoughness:.86,anisotropy:.33,rotation:.63,normal:.91,
    tile:.038,height:.00052,response:{sample:1,thickness:0.000852,density:.324,warp:2140,weft:461,bias:74,flexion:5.8,drag:1.18,friction:.56,loss:2.1}},
  {base:9,name:"Ponte knit",roughness:.72,loft:1.04,flex:.61,sheen:.26,sheenRoughness:.69,anisotropy:.22,rotation:0,normal:.5,
    tile:.023,height:.00026,response:{sample:2,thickness:0.000978,density:.284,warp:530,weft:257,bias:32,flexion:1.54,drag:1.03,friction:.42,loss:1.62}},
  {base:10,name:"Rib knit",roughness:.86,loft:1.16,flex:.88,sheen:.34,sheenRoughness:.85,anisotropy:.29,rotation:0,normal:.76,
    tile:.042,height:.00114,response:{sample:3,thickness:0.00126,density:.276,warp:511,weft:138,bias:24,flexion:1.82,drag:.86,friction:.61,loss:1.93}},
  {base:11,name:"Brushed fleece",roughness:.97,loft:1.64,flex:.66,sheen:.51,sheenRoughness:.97,anisotropy:.19,rotation:0,normal:.93,
    tile:.045,height:.00102,response:{thickness:0.00243,density:.295,warp:744,weft:371,bias:38,flexion:3.72,drag:1.04,friction:.75,loss:2.58}},
  {base:12,name:"Interlock",roughness:.82,loft:.94,flex:1.08,sheen:.24,sheenRoughness:.77,anisotropy:.14,rotation:0,normal:.61,
    tile:.026,height:.00037,response:{sample:4,thickness:0.000638,density:.187,warp:452,weft:177,bias:35,flexion:.72,drag:.92,friction:.5,loss:1.24}},
  {base:13,name:"Swim knit",roughness:.43,loft:.66,flex:.95,sheen:.32,sheenRoughness:.54,anisotropy:.57,rotation:.08,normal:.31,
    tile:.021,height:.00011,response:{sample:5,thickness:0.000491,density:.204,warp:328,weft:196,bias:50,flexion:.56,drag:1.12,friction:.34,loss:1.5}},
  {base:14,name:"Corduroy",roughness:.88,loft:1.38,flex:.39,sheen:.56,sheenRoughness:.79,anisotropy:.47,rotation:0,normal:.85,
    tile:.048,height:.00156,response:{thickness:0.00152,density:.361,warp:2020,weft:1090,bias:97,flexion:7.63,drag:1.21,friction:.66,loss:2.05}},
  {base:15,name:"Velvet",roughness:.68,loft:1.12,flex:.83,sheen:.88,sheenRoughness:.46,anisotropy:.49,rotation:0,normal:.36,
    tile:.044,height:.00041,response:{thickness:0.00138,density:.253,warp:1130,weft:790,bias:41,flexion:1.34,drag:1.16,friction:.61,loss:1.57}},
  {base:16,name:"Leather",roughness:.39,loft:1.46,flex:.28,sheen:.11,sheenRoughness:.39,anisotropy:.08,rotation:0,normal:.69,
    tile:.052,height:.00063,response:{thickness:0.00162,density:.586,warp:4200,weft:3370,bias:310,flexion:17.6,drag:1.27,friction:.53,loss:2.83}},
  {base:17,name:"Taffeta",roughness:.52,loft:1.29,flex:.52,sheen:.37,sheenRoughness:.37,anisotropy:.68,rotation:1.57,normal:.41,
    tile:.024,height:.00016,response:{thickness:0.000225,density:.092,warp:1640,weft:1520,bias:81,flexion:3.05,drag:1.33,friction:.36,loss:1.07}},
  {base:3,name:"Silk chiffon",roughness:.57,loft:1.25,flex:1.47,sheen:.32,sheenRoughness:.57,anisotropy:.57,rotation:.13,normal:.29,
    tile:.026,height:6.5e-05,response:{thickness:.000182,density:.043,warp:547,weft:421,bias:9.3,flexion:.084,drag:.55,friction:.28,loss:.68}},
  {base:1,name:"Silk charmeuse",roughness:.238,loft:.61,flex:.69,sheen:.63,sheenRoughness:.272,anisotropy:.87,rotation:.08,normal:.32,
    tile:.019,height:7.6e-05,response:{thickness:.000229,density:.084,warp:1035,weft:665,bias:15,flexion:.221,drag:1.095,friction:.153,loss:.89}},
  {base:17,name:"Silk organza",roughness:.433,loft:1.35,flex:.54,sheen:.33,sheenRoughness:.362,anisotropy:.65,rotation:.03,normal:.34,
    tile:.025,height:.000101,response:{thickness:.000213,density:.052,warp:1958,weft:1810,bias:63,flexion:2.255,drag:.824,friction:.319,loss:.967}},
  {base:5,name:"Linen gauze",roughness:.921,loft:1.28,flex:1.17,sheen:.137,sheenRoughness:.82,anisotropy:.135,rotation:.043,normal:.81,
    tile:.044,height:.00042,response:{thickness:.000504,density:.091,warp:959,weft:768,bias:19.3,flexion:.483,drag:.417,friction:.49,loss:1.127}},
  {base:16,name:"Waxed leather",roughness:.266,loft:1.49,flex:.213,sheen:.16,sheenRoughness:.391,anisotropy:.119,rotation:0,normal:.632,
    tile:.062,height:.000612,response:{thickness:.00184,density:.753,warp:5820,weft:4160,bias:388,flexion:24.01,drag:1.319,friction:.574,loss:2.93}},
  {base:16,name:"Suede",roughness:.944,loft:1.359,flex:.47,sheen:.446,sheenRoughness:.811,anisotropy:.227,rotation:.018,normal:.551,
    tile:.053,height:.000542,response:{thickness:.00127,density:.433,warp:2580,weft:1806,bias:163,flexion:7.83,drag:1.233,friction:.797,loss:2.628}},
  {base:4,name:"Brocade",roughness:.437,loft:1.28,flex:.376,sheen:.606,sheenRoughness:.465,anisotropy:.61,rotation:.552,normal:.744,
    tile:.071,height:.000672,response:{thickness:.000813,density:.271,warp:3170,weft:1980,bias:157,flexion:5.37,drag:1.209,friction:.488,loss:1.796}},
  {base:16,name:"Vinyl",roughness:.183,loft:1.304,flex:.281,sheen:.069,sheenRoughness:.26,anisotropy:.036,rotation:0,normal:.27,
    tile:.052,height:.000134,response:{thickness:.000716,density:.381,warp:1506,weft:1194,bias:235,flexion:8.63,drag:1.41,friction:.578,loss:2.304}},
  {base:1,name:"Metallic lamé",roughness:.285,loft:.891,flex:.623,sheen:.428,sheenRoughness:.376,anisotropy:.837,rotation:.28,normal:.423,
    tile:.024,height:.000172,response:{thickness:.000357,density:.139,warp:1690,weft:898,bias:54,flexion:1.176,drag:1.237,friction:.322,loss:1.271}},
  {base:4,name:"Canvas",roughness:.953,loft:1.27,flex:.322,sheen:.117,sheenRoughness:.923,anisotropy:.169,rotation:.016,normal:.918,
    tile:.039,height:.000417,response:{thickness:.000887,density:.401,warp:4760,weft:3450,bias:184,flexion:12.15,drag:1.276,friction:.654,loss:2.206}},
  {base:5,name:"Crepe",roughness:.691,loft:.843,flex:.988,sheen:.267,sheenRoughness:.589,anisotropy:.216,rotation:.777,normal:.759,
    tile:.023,height:.000269,response:{thickness:.000363,density:.114,warp:792,weft:529,bias:25.4,flexion:.49,drag:1.031,friction:.407,loss:1.273}},
  {base:3,name:"Lace",roughness:.64,loft:1.087,flex:1.22,sheen:.344,sheenRoughness:.506,anisotropy:.183,rotation:0,normal:.729,
    tile:.061,height:.00044,response:{thickness:.000637,density:.096,warp:419,weft:306,bias:16.3,flexion:.414,drag:.296,friction:.547,loss:1.174}},
  {base:10,name:"Cable knit",roughness:.958,loft:1.717,flex:.75,sheen:.415,sheenRoughness:.932,anisotropy:.369,rotation:.035,normal:.961,
    tile:.078,height:.001893,response:{thickness:.00388,density:.471,warp:620,weft:133,bias:17.2,flexion:4.77,drag:.604,friction:.757,loss:2.622}},
  {base:15,name:"Silk velvet",roughness:.616,loft:1.023,flex:.933,sheen:.924,sheenRoughness:.381,anisotropy:.623,rotation:0,normal:.365,
    tile:.039,height:.000602,response:{thickness:.001193,density:.208,warp:899,weft:581,bias:31,flexion:.863,drag:1.12,friction:.494,loss:1.482}},
  {base:3,name:"Silk georgette",roughness:.682,loft:1.163,flex:1.35,sheen:.306,sheenRoughness:.563,anisotropy:.363,rotation:.46,normal:.571,
    tile:.029,height:.000182,response:{thickness:.000237,density:.068,warp:658,weft:422,bias:13.1,flexion:.159,drag:.766,friction:.351,loss:.978}},
  {base:4,name:"Jacquard",roughness:.611,loft:1.105,flex:.531,sheen:.373,sheenRoughness:.558,anisotropy:.466,rotation:.19,normal:.724,
    tile:.063,height:.000483,response:{thickness:.000674,density:.231,warp:2162,weft:1459,bias:104,flexion:3.981,drag:1.179,friction:.43,loss:1.687}},
  {base:13,name:"Neoprene",roughness:.736,loft:1.511,flex:.362,sheen:.146,sheenRoughness:.743,anisotropy:.076,rotation:0,normal:.392,
    tile:.031,height:.000149,response:{thickness:.00247,density:.449,warp:967,weft:734,bias:110,flexion:11.45,drag:1.313,friction:.717,loss:2.771}},
  {base:2,name:"Chainmail",roughness:.382,loft:1.57,flex:.47,sheen:.052,sheenRoughness:.326,anisotropy:.37,rotation:.775,normal:.99,
    tile:.048,height:.001796,response:{thickness:.00381,density:3.94,warp:9300,weft:3100,bias:112,flexion:.697,drag:.474,friction:.417,loss:2.39}},
];

export type FabricLayer="top"|"outer"|"bottom";
type FabricChoice={fabric:number;outerFabric?:number;bottomFabric?:number};

// The top uses a stable zero-based material ID. Independent layer
// choices reserve zero for matching it, including old saved profiles.
export function getFabricIndex(p:FabricChoice,layer:FabricLayer) {
  const id=layer==="outer" ? p.outerFabric : layer==="bottom" ? p.bottomFabric : 0;
  if(id && Number.isInteger(id) && id>0 && id<=fabrics.length)return id-1;
  return Number.isInteger(p.fabric) && p.fabric>=0 && p.fabric<fabrics.length ? p.fabric : 0;
}
