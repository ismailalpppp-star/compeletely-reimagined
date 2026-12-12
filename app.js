const $ = s => document.querySelector(s);
const promptEl = $("#prompt"), messagesEl = $("#messages"), welcomeEl = $("#welcome");
let chats = JSON.parse(localStorage.getItem("cr_chats") || "[]");
let activeId = null, busy = false, recognition = null;
let apiSettings = JSON.parse(localStorage.getItem("cr_api_settings") || '{"provider":"groq","apiKey":"","model":"llama-3.3-70b-versatile"}');

function save(){ localStorage.setItem("cr_chats", JSON.stringify(chats)); renderHistory(); }
function current(){ return chats.find(c => c.id === activeId); }
function newChat(){ activeId = null; messagesEl.innerHTML = ""; welcomeEl.hidden = false; promptEl.value = ""; autoSize(); renderHistory(); promptEl.focus(); }
function ensureChat(firstText){ if(!current()){ const c={id:crypto.randomUUID(),title:firstText.slice(0,34)||"Yeni sohbet",messages:[],updated:Date.now()}; chats.unshift(c); activeId=c.id; } return current(); }
function renderHistory(){
  const box=$("#history"); box.innerHTML="";
  chats.forEach(c=>{const b=document.createElement("button");b.className="history-item"+(c.id===activeId?" active":"");b.innerHTML="<span>◌</span>";const t=document.createElement("span");t.textContent=c.title;b.append(t);b.onclick=()=>openChat(c.id);box.append(b);});
}
function openChat(id){activeId=id;const c=current();messagesEl.innerHTML="";welcomeEl.hidden=true;c.messages.forEach(m=>addMessage(m.role,m.content,false));renderHistory();$("#sidebar").classList.remove("open");}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function format(s){
  let out=escapeHtml(s);
  out=out.replace(/```([\s\S]*?)```/g,(_,x)=>"<pre><code>"+x.trim()+"</code></pre>");
  out=out.replace(/`([^`]+)`/g,"<code>$1</code>");
  out=out.replace(/\*\*(.*?)\*\*/g,"<b>$1</b>").replace(/\*(.*?)\*/g,"<i>$1</i>");
  out=out.replace(/^### (.*)$/gm,"<b>$1</b>").replace(/^## (.*)$/gm,"<b>$1</b>");
  out=out.replace(/^\s*[-*] (.*)$/gm,"• $1");
  return out.split(/\n{2,}/).map(p=>p.startsWith("<pre>")?p:"<p>"+p.replace(/\n/g,"<br>")+"</p>").join("");
}
function addMessage(role,content,animate=true){
  const row=document.createElement("div");row.className="message "+role;if(!animate)row.style.animation="none";
  const av=document.createElement("div");av.className="msg-avatar";av.textContent=role==="assistant"?"C":"S";
  const body=document.createElement("div");body.className="bubble";body.innerHTML=format(content);
  if(role==="assistant"){
    const actions=document.createElement("div");actions.className="msg-actions";
    const copy=document.createElement("button");copy.textContent="Kopyala";copy.onclick=()=>{navigator.clipboard?.writeText(content);toast("Yanıt kopyalandı.");};
    actions.append(copy);body.append(actions);
  }
  if(role==="user"){row.append(body,av);}else{row.append(av,body);}
  messagesEl.append(row);row.scrollIntoView({behavior:"smooth",block:"end"});return row;
}
function showTyping(){const r=document.createElement("div");r.className="message assistant";r.id="typing";r.innerHTML='<div class="msg-avatar">C</div><div class="typing"><i></i><i></i><i></i></div>';messagesEl.append(r);r.scrollIntoView({behavior:"smooth",block:"end"});}
function toast(t){const el=$("#toast");el.textContent=t;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600);}
function autoSize(){promptEl.style.height="auto";promptEl.style.height=Math.min(promptEl.scrollHeight,160)+"px";}
async function send(text){
  text=(text??promptEl.value).trim();if(!text||busy)return;
  const c=ensureChat(text);welcomeEl.hidden=true;promptEl.value="";autoSize();
  c.messages.push({role:"user",content:text});c.updated=Date.now();addMessage("user",text);save();
  busy=true;$("#sendBtn").disabled=true;showTyping();
  try{
    const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:c.messages,apiKey:apiSettings.apiKey,model:apiSettings.model})});
    const data=await response.json();
    $("#typing")?.remove();
    if(!response.ok)throw new Error(data.error||"İstek başarısız.");
    c.messages.push({role:"assistant",content:data.reply});c.updated=Date.now();addMessage("assistant",data.reply);save();
  }catch(err){
    $("#typing")?.remove();const msg="Bağlantı hatası: "+err.message;addMessage("assistant",msg);toast("Yanıt alınamadı.");
  }finally{busy=false;$("#sendBtn").disabled=false;promptEl.focus();}
}
$("#chatForm").addEventListener("submit",e=>{e.preventDefault();send();});
promptEl.addEventListener("input",autoSize);
promptEl.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}});
$("#newChat").onclick=newChat;
document.addEventListener("click",e=>{const b=e.target.closest("[data-prompt]");if(b)send(b.dataset.prompt);});
$("#themeBtn").onclick=()=>{document.body.classList.toggle("light");localStorage.setItem("cr_theme",document.body.classList.contains("light")?"light":"dark");};
const settingsModal=$("#settingsModal"), apiKeyInput=$("#apiKey"), modelSelect=$("#modelSelect"), testResult=$("#testResult");
function openSettings(){apiKeyInput.value=apiSettings.apiKey||"";modelSelect.value=apiSettings.model||"llama-3.3-70b-versatile";testResult.textContent="";testResult.className="test-result";settingsModal.hidden=false;}
function closeSettings(){settingsModal.hidden=true;}
$("#settingsBtn").onclick=openSettings;$("#closeSettings").onclick=closeSettings;
settingsModal.addEventListener("click",e=>{if(e.target===settingsModal)closeSettings();});
$("#toggleKey").onclick=()=>{apiKeyInput.type=apiKeyInput.type==="password"?"text":"password";$("#toggleKey").textContent=apiKeyInput.type==="password"?"Göster":"Gizle";};
$("#saveSettings").onclick=()=>{apiSettings={provider:"groq",apiKey:apiKeyInput.value.trim(),model:modelSelect.value};localStorage.setItem("cr_api_settings",JSON.stringify(apiSettings));$("#modelName").textContent=modelSelect.options[modelSelect.selectedIndex].text;toast("API ayarları kaydedildi.");closeSettings();health();};
$("#testApi").onclick=async()=>{const key=apiKeyInput.value.trim();if(!key){testResult.textContent="Önce API anahtarını gir.";testResult.className="test-result error";return;}testResult.textContent="Bağlantı kontrol ediliyor...";testResult.className="test-result";$("#testApi").disabled=true;try{const r=await fetch("/api/test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:key,model:modelSelect.value})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||"Bağlantı kurulamadı.");testResult.textContent=d.message;testResult.className="test-result success";}catch(err){testResult.textContent=err.message;testResult.className="test-result error";}finally{$("#testApi").disabled=false;}};

if(localStorage.getItem("cr_theme")==="light")document.body.classList.add("light");
$("#menuBtn").onclick=()=>$("#sidebar").classList.toggle("open");
$("#clearAll").onclick=()=>{if(confirm("Tüm sohbet geçmişi silinsin mi?")){chats=[];save();newChat();toast("Sohbet geçmişi temizlendi.");}};
async function health(){
 try{const r=await fetch("/api/health");const d=await r.json();const configured=Boolean(apiSettings.apiKey||d.configured);const dot=$("#statusDot"),txt=$("#statusText");dot.parentElement.className="connection "+(configured?"online":"offline");txt.textContent=configured?"API anahtarı tanımlı":"API anahtarı eksik";if(apiSettings.model)$("#modelName").textContent=modelSelect.options[modelSelect.selectedIndex]?.text||apiSettings.model;}
 catch{$("#statusText").textContent="Sunucuya ulaşılamıyor";$("#statusDot").parentElement.className="connection offline";}
}
$("#voiceBtn").onclick=()=>{
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){toast("Bu tarayıcı sesle yazmayı desteklemiyor.");return;}
 if(recognition){recognition.stop();recognition=null;$("#voiceBtn").classList.remove("listening");return;}
 recognition=new SR();recognition.lang="tr-TR";recognition.interimResults=true;$("#voiceBtn").classList.add("listening");
 recognition.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;promptEl.value=t;autoSize();};
 recognition.onend=()=>{$("#voiceBtn").classList.remove("listening");recognition=null;};
 recognition.onerror=()=>toast("Ses tanıma kullanılamadı.");recognition.start();
};
renderHistory();health();