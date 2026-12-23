
(function(){
  const fab=document.getElementById('voiceFab'),modal=document.getElementById('voiceModal'),closeBtn=document.getElementById('voiceClose');
  if(!fab||!modal||!closeBtn) return;
  const head=modal.querySelector('.voice-head'),body=modal.querySelector('.voice-body'),panel=modal.querySelector('.voice-panel'),grip=modal.querySelector('.voice-swipe-grip');
  if(!head||!body||!panel||!grip) return;
  const touchMode=matchMedia('(max-width:640px), (pointer:coarse)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let start=null,previousOverflow='',timer=0;
  const reset=()=>{start=null;modal.classList.remove('dragging');panel.style.removeProperty('--voice-drag');};
  const finish=()=>{
    clearTimeout(timer);timer=0;
    modal.classList.remove('open','closing');reset();panel.style.removeProperty('--voice-exit');
    modal.setAttribute('aria-hidden','true');fab.setAttribute('aria-expanded','false');document.body.style.overflow=previousOverflow;
    fab.focus({preventScroll:true});
  };
  const open=()=>{
    if(modal.classList.contains('open')) return;
    reset();previousOverflow=document.body.style.overflow;
    modal.classList.add('open');modal.setAttribute('aria-hidden','false');fab.setAttribute('aria-expanded','true');document.body.style.overflow='hidden';panel.scrollTop=0;
  };
  const close=()=>{
    if(!modal.classList.contains('open')||modal.classList.contains('closing')) return;
    start=null;
    if(reduced.matches){finish();return;}
    // Freeze the current drag position before switching to the exit transition.
    panel.style.setProperty('--voice-exit',Math.ceil(window.innerHeight-panel.getBoundingClientRect().top+Math.max(0,parseFloat(panel.style.getPropertyValue('--voice-drag'))||0)+24)+'px');
    panel.getBoundingClientRect();modal.classList.remove('dragging');
    modal.classList.add('closing');timer=setTimeout(finish,420);
  };
  panel.addEventListener('transitionend',e=>{if(e.target===panel&&e.propertyName==='transform'&&modal.classList.contains('closing'))finish();});
  fab.addEventListener('click',open);closeBtn.addEventListener('click',close);
  modal.addEventListener('click',e=>{if(e.target===modal&&!touchMode.matches)close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.classList.contains('open'))close();});
  grip.addEventListener('touchstart',e=>{
    if(modal.classList.contains('closing'))return;
    reset();
    if(!touchMode.matches||!modal.classList.contains('open')||panel.scrollTop>1||e.touches.length!==1||e.target.closest('button,a,input,select,textarea,[role="button"]'))return;
    const t=e.touches[0];start={id:t.identifier,x:t.clientX,y:t.clientY};
  },{passive:true});
  grip.addEventListener('touchmove',e=>{
    if(!start)return;
    if(e.touches.length!==1){reset();return;}
    const t=e.touches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;
    if(t.identifier!==start.id||dy < -12||(Math.abs(dx)>24&&Math.abs(dx)>Math.abs(dy))){reset();return;}
    if(!reduced.matches&&dy>6){modal.classList.add('dragging');panel.style.setProperty('--voice-drag',Math.max(0,dy)+'px');}
  },{passive:true});
  grip.addEventListener('touchend',e=>{
    if(!start)return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===start.id),dy=t?t.clientY-start.y:0,dx=t?t.clientX-start.x:0;
    if(modal.classList.contains('open')&&touchMode.matches&&dy>=120&&dy>Math.abs(dx)*1.5)close();else reset();
  },{passive:true});
  grip.addEventListener('touchcancel',()=>{if(!modal.classList.contains('closing'))reset();},{passive:true});
})();
