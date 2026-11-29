// Source values from Bubble.Runner_.Duck.Lobby.Fixed.html before weapon price scaling.
export const hats = [
  {id:'none',n:'No Hat',p:0},{id:'cap',n:'Red Cap',p:40},{id:'party',n:'Party Hat',p:70},{id:'top',n:'Top Hat',p:120},{id:'cow',n:'Cowboy Hat',p:150},{id:'halo',n:'Glowing Halo',p:200},{id:'prop',n:'Propeller Beanie',p:260},{id:'wiz',n:'Wizard Hat',p:350},{id:'viking',n:'Viking Helm',p:450},{id:'crown',n:'Golden Crown',p:900},
];

export const weapons = [
  {id:'fist',n:'Fists',i:'👊',p:0,t:'m',d:8,r:40,cd:18},{id:'sword',n:'Sword',i:'🗡️',p:100,t:'m',d:20,r:64,cd:24},{id:'katana',n:'Katana',i:'⚔️',p:250,t:'m',d:15,r:72,cd:12},{id:'hammer',n:'Duck Hammer',i:'🔨',p:300,t:'m',d:45,r:58,cd:45},{id:'ray',n:'Ray Gun',i:'🔫',p:350,t:'r',d:14,cd:18,sp:14,col:'#0f8'},{id:'spread',n:'Scatter Ray',i:'💥',p:600,t:'r',d:8,cd:40,sp:12,n2:5,col:'#fa0'},{id:'plasma',n:'Plasma Cannon',i:'☄️',p:900,t:'r',d:40,cd:55,sp:9,col:'#f0f',big:1},{id:'dagger',n:'Dagger',i:'🔪',p:150,t:'m',d:9,r:46,cd:8},{id:'spear',n:'Spear',i:'🔱',p:400,t:'m',d:28,r:100,cd:30},{id:'laser',n:'Laser Rifle',i:'🔦',p:500,t:'r',d:6,cd:5,sp:20,col:'#f33'},{id:'frost',n:'Frost Ray',i:'❄️',p:700,t:'r',d:13,cd:12,sp:15,col:'#9ef'},{id:'rail',n:'Railgun',i:'🛰️',p:1200,t:'r',d:90,cd:90,sp:32,col:'#8ff',big:1},{id:'nova',n:'Nova Blaster',i:'🌟',p:1500,t:'r',d:10,cd:50,sp:11,n2:9,col:'#ff4'},{id:'axe',n:'Battle Axe',i:'🪓',p:350,t:'m',d:35,r:64,cd:36},{id:'saw',n:'Chainsaw',i:'🪚',p:650,t:'m',d:6,r:52,cd:4},{id:'bow',n:'Longbow',i:'🏹',p:450,t:'r',d:30,cd:30,sp:18,col:'#c93'},{id:'duck',n:'Duck Blaster',i:'🦆',p:550,t:'r',d:7,cd:6,sp:16,col:'#fd0'},{id:'boom',n:'Boom Shotgun',i:'🧨',p:800,t:'r',d:12,cd:45,sp:13,n2:6,col:'#f80'},{id:'tesla',n:'Tesla Coil',i:'⚡',p:1000,t:'r',d:18,cd:14,sp:17,n2:3,col:'#6cf'},{id:'cosmic',n:'Cosmic Blade',i:'🌌',p:2000,t:'m',d:50,r:85,cd:18},{id:'death',n:'Death Ray',i:'💀',p:2500,t:'r',d:70,cd:100,sp:36,col:'#f0f',big:1},
];

export const missions = [
  {k:'dist',t:'Run %n m in Bubble Run',n:300,r:100},{k:'orbs',t:'Collect %n orbs',n:15,r:80},{k:'hits',t:'Land %n hits on players in the arena',n:20,r:150},{k:'pk',t:'Defeat %n other players',n:1,r:250},
];

export const maps = {
  lobby: [
    {x:900,w:48,t:24},{x:948,w:48,t:48},{x:996,w:48,t:72},
    {x:1044,w:48,t:72},{x:1092,w:48,t:48},{x:1140,w:48,t:24},
    {x:450,w:120,t:130,h:12},{x:1420,w:140,t:120,h:12},{x:1600,w:110,t:210,h:12},
  ],
  arena: [
    {x:600,w:48,t:24},{x:648,w:48,t:48},{x:696,w:48,t:72},{x:744,w:48,t:96},{x:792,w:48,t:120},
    {x:840,w:48,t:120},{x:888,w:48,t:96},{x:936,w:48,t:72},{x:984,w:48,t:48},{x:1032,w:48,t:24},
    {x:220,w:160,t:120,h:12},{x:1320,w:160,t:120,h:12},{x:690,w:200,t:240,h:12},
  ],
};

export const stations = [
  {x:350,n:'HAT SHOP',e:'🎩',a:{type:'modal',target:'hats'}},
  {x:500,n:'ACCESSORIES',e:'🪶',a:{type:'modal',target:'accessories'}},
  {x:800,n:'WEAPON SHOP',e:'⚔️',a:{type:'modal',target:'wps'}},
  {x:1250,n:'MISSIONS',e:'📋',a:{type:'modal',target:'ms'}},
  {x:1750,n:'ARENA (PVP)',e:'🥊',a:{type:'scene',target:'arena'}},
  {x:2100,n:'BUBBLE RUN',e:'🏃',a:{type:'scene',target:'run'}},
];