const avatars = ['builder','bot','chat','spark','trade','bolt'];
const palette = ['#087F73','#2563EB','#5856D6','#9333EA','#DB2777','#E85232','#F59E0B','#202B3C'];
const actions = {book:'Booking page', services:'Services', areas:'Service area', hours:'Hours', pricing:'Pricing', callback:'Callback form', question:'Ask this question'};
const symbols = {wrench:'Wrench',pin:'Map pin',clock:'Clock',phone:'Phone',chat:'Chat',spark:'Sparkles',bolt:'Lightning',help:'Question'};
const defaults = {
  business:'Summit Plumbing', title:'Summit Plumbing', avatar:'builder', photo:'',
  color:palette[0], theme:'light', position:'right', radius:20, launcher:'chat', startOpen:false, branding:true,
  greeting:'How can I help you today?', placeholder:'Type a message…',
  fallback:'I don’t have an answer for that yet. Please contact our team for more details.',
  services:'We repair leaks, clear drains, install fixtures and service water heaters.',
  hours:'We’re open Monday to Friday from 8 am to 5 pm and Saturday from 8 am to noon.',
  areas:'We serve Lowell, Chelmsford, Westford and Billerica.',
  phone:'(978) 555-0142',pricing:'Pricing depends on the job. Please contact us for an estimate.',
  emergency:'Our website chat is for non-emergency questions only.',
  faqs:[
    {question:'Do you install water heaters?',keywords:'water heater, water heaters, tankless',answer:'We install and repair both tank and tankless water heaters.'},
    {question:'Can you clear a clogged drain?',keywords:'clog, clogged drain, slow drain',answer:'Yes, we clear blocked sink, tub and shower drains.'},
    {question:'How can I pay?',keywords:'payment, credit card, how to pay',answer:'We accept cash, checks and major credit cards.'}
  ],
  prompts:[
    {label:'Book an appointment',icon:'clock',action:'book'},
    {label:'What services do you offer?',icon:'wrench',action:'services'},
    {label:'What areas do you serve?',icon:'pin',action:'areas'},
    {label:'Request a callback',icon:'phone',action:'callback'}
  ],
  capture:true, askTown:false, askTime:false, endpoint:'', oneModeId:'', oneModeName:'', bookingUrl:''
};
function newAssistant(name) {
  return {...structuredClone(defaults),business:name,title:name,faqs:[],services:'',hours:'',areas:'',phone:'',pricing:'',capture:false};
}
// Allowlist all fields before imported data reaches the editor or widget.
function readConfig(raw) {
  function assert(ok) { if (!ok) throw new Error('Invalid Website Assistant settings. Choose a JSON backup from this editor.'); }
  assert(raw && typeof raw === 'object');
  // OneMode-hosted backups omit standalone destinations. Older drafts have no booking page.
  raw = {endpoint:'',oneModeId:'',oneModeName:'',bookingUrl:'',...raw};
  const config = {};
  const string = (s,max) => typeof s === 'string' && s.length <= max;
  for (const [key,example] of Object.entries(defaults)) {
    const value = raw[key];
    assert(Object.hasOwn(raw,key) && typeof value === typeof example);
    if (typeof value === 'string') assert(string(value,key === 'photo' ? 240000 : 2000));
    config[key] = value;
  }
  assert(!config.photo || /^data:image\/(webp|jpeg|png);base64,[a-z0-9+/]+=*$/i.test(config.photo));
  assert(avatars.includes(config.avatar) && /^#[0-9a-f]{6}$/i.test(config.color));
  assert(['light','dark','auto'].includes(config.theme) && ['left','right'].includes(config.position));
  assert(['chat','messages','spark'].includes(config.launcher) && Number.isInteger(config.radius) && config.radius>=0 && config.radius<=30);
  assert(Array.isArray(config.prompts) && config.prompts.length<=6 && Array.isArray(config.faqs) && config.faqs.length<=100);
  config.prompts = config.prompts.map(({label,icon,action})=>{
    assert(string(label,65) && typeof icon === 'string' && Object.hasOwn(symbols,icon) && typeof action === 'string' && Object.hasOwn(actions,action));
    return {label, icon, action};
  });
  config.faqs = config.faqs.map(({question,keywords,answer})=>{
    assert(string(question,150) && string(keywords,350) && string(answer,1200));
    return {question,keywords,answer};
  });
  return config;
}
function exportConfig(config) {
  return {...config,bookingUrl:bookingDestination(config.bookingUrl)};
}
function widgetScript(config) {
  const data = JSON.stringify(exportConfig(config)).replaceAll('<','\\u003c');
  const runtime = [avatarSvg, icon, assistantReply, validEndpoint, bookingDestination, oneModeTarget, callbackForm, mountAssistant].join('\n');
  return `/* OneMode Website Assistant */
(() => {
  'use strict';
  ${runtime}
  function start() {
    if (document.getElementById('onemode-assistant')) return;
    const host = document.createElement('div');
    host.id = 'onemode-assistant';
    host.style.cssText = 'display:block;width:0;height:0';
    document.body.append(host);
    mountAssistant(host,${data});
  }
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded',start,{once:true});
})();`;
}
