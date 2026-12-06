// Apply before the page paints, and share the same preference with login.
(()=>{
  const key='typegoda-theme',root=document.documentElement;
  const normalize=value=>value==='dark'?'dark':'light';
  function apply(value,save=false){
    const theme=normalize(value),dark=theme==='dark';root.dataset.theme=theme;
    if(save)try{localStorage.setItem(key,theme);}catch{}
    for(const button of document.querySelectorAll('[data-theme-toggle]')){
      button.setAttribute('aria-pressed',String(dark));
      button.title=dark?'Switch to day mode':'Switch to dark mode';
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#0b1220':'#132333');
    window.dispatchEvent(new CustomEvent('themechange',{detail:{theme}}));
  }
  let saved;try{saved=localStorage.getItem(key);}catch{}
  apply(saved);
  document.addEventListener('DOMContentLoaded',()=>{
    apply(root.dataset.theme);
    for(const button of document.querySelectorAll('[data-theme-toggle]'))button.addEventListener('click',()=>apply(root.dataset.theme==='dark'?'light':'dark',true));
  },{once:true});
  window.addEventListener('storage',event=>{if(event.key===key||event.key===null)apply(event.newValue);});
})();
