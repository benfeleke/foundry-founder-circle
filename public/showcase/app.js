import {people,places} from './data.js';
import {MarbleGlobe} from './globe.js';
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>`<svg aria-hidden="true" class="icon ${cls}"><use href="#i-${name}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))??def}catch{return def}};
const save=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val))}catch{}};
const state={tab:'overview',query:'',industry:'',city:'',selectedCity:'',expandMembers:false,expandAlumni:false,profile:null,bookmarks:load('foundry-demo-saved',[]),requests:load('foundry-demo-requests',[])};
const industries=[...new Set(people.map(p=>p.sector))].sort();
const cities=[...new Set(people.map(p=>p.city))].sort();
const locations=places.map(place=>({...place,count:people.filter(p=>p.city===place.city).length}));
let lastFocus=null,toastTimer=null;

$('#industryFilter').innerHTML='<option value="">All industries</option>'+industries.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
$('#cityFilter').innerHTML='<option value="">All cities</option>'+cities.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
$('#statPeople').textContent=String(people.length).padStart(2,'0');
$('#statCities').textContent=String(cities.length).padStart(2,'0');
$('#statSectors').textContent=String(industries.length).padStart(2,'0');

const globe=new MarbleGlobe({canvas:$('#globeCanvas'),overlay:$('#arcCanvas'),zone:$('#globeZone'),tooltip:$('#mapTooltip'),locations,onPick(city){
  state.city=city;state.selectedCity=city;$('#cityFilter').value=city;globe.markSelected(city);renderDirectory();
  if(innerWidth<950)$('#directorySections').scrollIntoView({behavior:'smooth',block:'start'});
  announce('Showing sample builders in '+city);
}});
$('#rotateBtn').addEventListener('click',()=>{globe.rotating=!globe.rotating;$('#rotateBtn').classList.toggle('active',globe.rotating);$('#rotateBtn').setAttribute('aria-pressed',String(globe.rotating));announce(globe.rotating?'Globe rotation enabled':'Globe rotation paused');});
$('#linesBtn').addEventListener('click',()=>{globe.showLines=!globe.showLines;$('#linesBtn').classList.toggle('active',globe.showLines);$('#linesBtn').setAttribute('aria-pressed',String(globe.showLines));});
$('#resetGlobeBtn').addEventListener('click',()=>{globe.reset();state.selectedCity='';state.city='';$('#cityFilter').value='';renderDirectory();announce('Globe view reset');});

function normalize(s){return String(s??'').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9+]+/g,' ').trim()}
const aliases={sf:'san francisco',nyc:'new york',ny:'new york',london:'london',bangalore:'bengaluru',blr:'bengaluru',saopaulo:'sao paulo',ml:'machine learning',ai:'artificial intelligence',vc:'venture capital',devtools:'developer tools',ecommerce:'e commerce'};
const filler=new Set('find show me someone somebody people person who has have working work in on at the a an and or with to is are of from based experience experienced building builds built founders founder cofounders cofounder looking connect introduce intro want interested for can you how do i alumni member members residents current past former expert experts knows know'.split(' '));
function matchesQuery(person,q){
  if(!q.trim())return true;
  const norm=normalize(q),text=normalize([person.name,person.role,person.company,person.sector,person.skills.join(' '),person.city,person.country,person.house,person.about,person.opportunities.join(' '),person.pastEmployers.join(' ')].join(' '));
  if(/\balumni\b|\bformer\b|\bpast member/.test(norm)&&person.status!=='alumni')return false;
  if(/\bcurrent\b|\bresident\b/.test(norm)&&person.status!=='member')return false;
  if(/\bfounders?\b|\bcofounders?\b|\bceo\b/.test(norm)&&!(/founder|ceo/i.test(person.role)))return false;
  if(/\binvestor\b|\binvestors\b|\bvc\b|\bfundrais/.test(norm)&&!person.opportunities.join(' ').toLowerCase().includes('investor')&&!person.skills.join(' ').toLowerCase().includes('venture capital'))return false;
  const matchingCity=cities.find(c=>norm.includes(normalize(c))||Object.keys(aliases).some(a=>aliases[a]===normalize(c)&&new RegExp('\\b'+a+'\\b').test(norm)));
  if(matchingCity&&person.city!==matchingCity)return false;
  const tokens=norm.split(' ').filter(Boolean).filter(w=>!filler.has(w)&&w.length>1);
  const cityWords=matchingCity?normalize(matchingCity).split(' '):[];
  const meaningful=tokens.filter(w=>!cityWords.includes(w)&&!(['city','town','area','location','startup','startups'].includes(w)));
  if(!meaningful.length)return true;
  // Terms such as 'fintech', 'AI', or 'engineering' match explicit skills and domains.
  const expandable=meaningful.map(w=>aliases[w]||w);
  return expandable.every((expanded,i)=>{
    const word=meaningful[i];if(['alumni','former','past','current','resident','member','members'].includes(word))return true;
    if(['founder','founders','cofounder','cofounders','ceo','investor','investors','vc'].includes(word))return true;
    if(word==='ai')return /\b(ai|machine learning|artificial intelligence)\b/.test(text);
    if(word.length<=3){if(new RegExp('\\b'+word+'\\b').test(text)||text.includes(expanded))return true;}
    else if(text.includes(word)||text.includes(expanded))return true;
    if(word==='designer'&&text.includes('design'))return true;
    if(word==='engineer'&&text.includes('engineering'))return true;
    if(word==='payments'&&text.includes('fintech'))return true;
    if(word==='hiring'&&person.opportunities.some(o=>/hiring/i.test(o)))return true;
    return false;
  });
}
function filteredPeople(){return people.filter(p=>(!state.industry||p.sector===state.industry)&&(!state.city||p.city===state.city)&&matchesQuery(p,state.query));}
function avatar(p,large=false){return `<span class="member-avatar ${large?'large':''}" style="--av1:${p.avatar[0]};--av2:${p.avatar[1]}" role="img" aria-label="Illustrative initials avatar"><span>${esc(p.initials)}</span></span>`;}
function card(p){return `<button type="button" class="member-card" data-profile="${esc(p.id)}" aria-label="View sample profile of ${esc(p.name)}">
  ${avatar(p)}<span class="member-data"><span class="member-main"><span class="member-name">${esc(p.name)}</span><span class="demo-mark" title="Fictional demo profile">✳</span></span><span class="member-role">${esc(p.role)} · ${esc(p.company)}</span>
  <span class="member-tags"><span class="microtag">${esc(p.sector)}</span><span class="microtag location">${icon('pin','sm')}${esc(p.city)}</span><span class="microtag">${esc(p.house)}</span></span></span>${icon('chevron','card-chevron')}</button>`;}
function section(kind,matches){const isMember=kind==='member',all=matches.filter(p=>p.status===kind),expanded=isMember?state.expandMembers:state.expandAlumni,title=isMember?'Foundry Members':'Foundry Alumni',limit=state.query||state.city||state.industry||state.tab!== 'overview'?all.length:4;
  const shown=expanded?all:all.slice(0,limit);const label=isMember?'CURRENT RESIDENTS':'THE ALUMNI CIRCLE';
  return `<section class="directory-section" aria-label="${title}"><div class="section-header"><div><div class="eyebrow">${label}</div><h3>${title} <span class="count">${all.length.toString().padStart(2,'0')}</span></h3></div>
  ${all.length>limit?`<button class="view-link" data-expand="${kind}" type="button">${expanded?'Show less':'View all'} ${icon('arrow','sm')}</button>`:''}</div>
  <div class="member-list">${shown.length?shown.map(card).join(''):`<div class="empty-state"><strong>No matching ${isMember?'members':'alumni'}.</strong>Try a different search, industry, or city.</div>`}</div></section>`;}
function renderDirectory(){const matches=filteredPeople();$('#directorySections').innerHTML=(state.tab==='members'?'':section('member',matches))+(state.tab==='alumni'?'':section('alumni',matches));
  // Correct single-category views: members tab shows members, alumni tab shows alumni.
  if(state.tab==='members')$('#directorySections').innerHTML=section('member',matches);
  if(state.tab==='alumni')$('#directorySections').innerHTML=section('alumni',matches);
  $('#clearFilters').hidden=!(state.query||state.industry||state.city);
  $('#searchFeedback').textContent=(state.query||state.industry||state.city||state.tab!=='overview')?`${matches.filter(p=>state.tab==='overview'||state.tab==='network'||(state.tab==='members'&&p.status==='member')||(state.tab==='alumni'&&p.status==='alumni')).length} matching sample profiles${state.city?' · '+state.city:''}`:'';
  $('#globeCaption').innerHTML=state.city?`FILTERING: ${esc(state.city.toUpperCase())} <span>✳</span>`:'DRAG TO EXPLORE <span>↗</span>';
  $$('.main-nav a').forEach(a=>a.classList.toggle('active',a.dataset.tab===state.tab));
  $('#searchTitle').innerHTML=state.tab==='members'?'Meet the <em>builders.</em>':state.tab==='alumni'?'Meet the <em>alumni.</em>':state.tab==='network'?'Explore your <em>world.</em>':'Who do you want<br/>to <em>connect with?</em>';
}
function announce(message){const toast=$('#toast');toast.textContent=message;toast.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('visible'),3500)}
$('#directorySections').addEventListener('click',e=>{const button=e.target.closest('[data-profile]');if(button)openProfile(button.dataset.profile);const expand=e.target.closest('[data-expand]');if(expand){if(expand.dataset.expand==='member')state.expandMembers=!state.expandMembers;else state.expandAlumni=!state.expandAlumni;renderDirectory();}});
$('#searchForm').addEventListener('submit',e=>{e.preventDefault();state.query=$('#searchInput').value.trim();renderDirectory();if(state.query)announce('Showing sample matches for your search');});
$('#searchInput').addEventListener('input',e=>{state.query=e.target.value.trim();renderDirectory();});
$$('[data-prompt]').forEach(btn=>btn.addEventListener('click',()=>{$('#searchInput').value=btn.dataset.prompt;state.query=btn.dataset.prompt;renderDirectory();$('#searchInput').focus();}));
$('#industryFilter').addEventListener('change',e=>{state.industry=e.target.value;renderDirectory();});
$('#cityFilter').addEventListener('change',e=>{state.city=e.target.value;state.selectedCity=e.target.value;if(state.city)globe.markSelected(state.city);else globe.selectedCity=null;renderDirectory();});
$('#clearFilters').addEventListener('click',()=>{state.query='';state.city='';state.industry='';state.selectedCity='';globe.selectedCity=null;$('#searchInput').value='';$('#industryFilter').value='';$('#cityFilter').value='';renderDirectory();});
function handleHash(){const hash=location.hash.replace('#','').toLowerCase();if(hash.startsWith('profile/')){openProfile(hash.split('/')[1],false);return;}state.tab=['overview','members','alumni','network'].includes(hash)?hash:'overview';renderDirectory();}
addEventListener('hashchange',handleHash);

function field(label,val){return `<div class="info-field"><div class="info-label">${esc(label)}</div><div class="info-value ${!val?'faint':''}">${val?esc(val):'Not provided'}</div></div>`;}
function group(n,title,content){return `<section class="profile-group"><h3 class="profile-group-heading"><span>${String(n).padStart(2,'0')}</span>${esc(title)}</h3>${content}</section>`;}
function chips(list){return `<div class="skill-wrap">${list.map(s=>`<span class="skill-chip">${esc(s)}</span>`).join('')}</div>`;}
function offerings(list){return list.map(i=>`<div class="opportunity-item">${icon('check','sm')}<span>${esc(i)}</span></div>`).join('');}
function openProfile(id,updateHash=true){const p=people.find(x=>x.id===id);if(!p)return;state.profile=p;lastFocus=document.activeElement;if(updateHash)globe.markSelected(p.city);
 const saved=state.bookmarks.includes(p.id),requests=state.requests.filter(r=>r.to===p.id).length;
 $('#drawerContents').innerHTML=`<div class="drawer-topbar"><span class="text">FOUNDRY NETWORKS / SAMPLE PROFILE</span><button class="close-btn" id="closeProfile" aria-label="Close profile">${icon('close')}</button></div>
 <div class="drawer-inner"><div class="profile-intro">${avatar(p,true)}<div><h2 id="profileTitle">${esc(p.name)}</h2><div class="profile-position">${esc(p.role)} at ${esc(p.company)}</div><div class="profile-subtags"><span class="profile-badge">${p.status==='member'?'Current member':'Alumni'}</span><span class="profile-badge green">✳ Fictional demo profile</span></div></div></div>
 <div class="profile-actions"><button class="primary-btn" id="connectBtn">${icon('message')} Request introduction</button><button class="secondary-btn ${saved?'saved':''}" id="saveProfileBtn">${icon('bookmark')} ${saved?'Saved':'Save'}</button><button class="secondary-btn" id="shareProfileBtn">${icon('link')} Copy link</button></div>
 <div class="profile-summary"><div class="summary-kicker">ABOUT THIS BUILDER</div><p>${esc(p.about)}</p></div>
 ${group(1,'Identity',`<div class="info-grid">${field('Full name',p.name)}${field('Verified membership','Not verified · sample data')}${field('Profile image','Illustrative avatar')}${field('Profile status','Fictional demonstration')}</div>`)}
 ${group(2,'Foundry membership',`<div class="info-grid">${field('Status',p.status==='member'?'Current resident':'Alumni')}${field('Foundry house',p.house)}${field('Membership years',p.years)}${field('Previously associated houses','Not provided')}</div>`)}
 ${group(3,'Professional background',`<div class="info-grid">${field('Current role',p.role)}${field('Employer',p.company)}${field('Past employers',p.pastEmployers.join(' · '))}${field('Professional summary',p.about)}</div>`)}
 ${group(4,'Startup information',`<div class="info-grid">${field('Company',p.company)}${field('Industry / sector',p.sector)}${field('Website',p.website)}${field('Stage',p.stage)}${field('Description',p.companyDescription)}${field('Logo','Not provided')}</div>`)}
 ${group(5,'Expertise',chips(p.skills))}
 ${group(6,'Location',`<div class="info-grid">${field('Current city',p.city)}${field('Current country',p.country)}${field('Hometown (self-reported demo)',p.hometown)}${field('Location visibility','City level')}</div><div class="profile-map-mini">${icon('world')} <span>${esc(p.city)}, ${esc(p.country)} · Approximate city location only</span></div>`)}
 ${group(7,'Contact',`<div class="info-grid">${field('LinkedIn URL',null)}${field('WhatsApp','Private / not provided')}${field('Email','Private / not provided')}${field('Preferred contact','Request an introduction')}</div><p class="contact-note">This fictional preview does not expose phone numbers, emails, or invented LinkedIn accounts. Members choose which contact fields to share in the real product.</p>`)}
 ${group(8,'Opportunities',offerings(p.opportunities))}
 ${group(9,'Relationships',`<div class="info-grid">${field('Mutual connections','Not available in demo')}${field('Previous collaborations','Not provided')}${field('Introduction interests',p.relationships.join('; '))}${field('Verified mutual relationships','None in demo')}</div>`)}
 ${group(10,'Activity',`<div class="info-grid">${field('Profile updated',p.lastUpdated+' · sample')}${field('Your local introduction requests',String(requests))}${field('Successful connections','Not tracked in demo')}${field('Recent activity','No real activity data')}</div>`)}
 <p class="profile-footnote">All names, companies, histories, cities, and affiliations in this profile are fictional and provided for product demonstration.</p></div>`;
 $('#drawerLayer').hidden=false;document.body.classList.add('modal-open');$('#profileDrawer').focus();
 $('#closeProfile').addEventListener('click',closeProfile);
 $('#connectBtn').addEventListener('click',()=>openIntro(p));
 $('#saveProfileBtn').addEventListener('click',()=>{state.bookmarks=state.bookmarks.includes(p.id)?state.bookmarks.filter(x=>x!==p.id):[...state.bookmarks,p.id];save('foundry-demo-saved',state.bookmarks);$('#saveProfileBtn').classList.toggle('saved',state.bookmarks.includes(p.id));$('#saveProfileBtn').innerHTML=icon('bookmark')+(state.bookmarks.includes(p.id)?' Saved':' Save');announce(state.bookmarks.includes(p.id)?'Profile saved locally':'Profile removed from saved');});
 $('#shareProfileBtn').addEventListener('click',async()=>{const link=location.href.split('#')[0]+'#profile/'+p.id;try{await navigator.clipboard.writeText(link);announce('Demo profile link copied')}catch{announce('Copy this demo link: '+link);}});
 if(updateHash)history.replaceState(null,'','#profile/'+p.id);
}
function closeProfile(){if($('#drawerLayer').hidden)return;$('#drawerLayer').hidden=true;state.profile=null;document.body.classList.remove('modal-open');if(location.hash.startsWith('#profile/'))history.replaceState(null,'','#'+state.tab);lastFocus?.focus?.();}
$('#drawerBackdrop').addEventListener('click',closeProfile);
function closeModal(){if($('#modalLayer').hidden)return;$('#modalLayer').hidden=true;if($('#drawerLayer').hidden)document.body.classList.remove('modal-open');$('#modalContents').innerHTML='';lastFocus?.focus?.();}
$('#modalBackdrop').addEventListener('click',closeModal);
function modal(title,eyebrow,body,actions=''){lastFocus=document.activeElement;$('#modalContents').innerHTML=`<div class="modal-top"><div><div class="modal-eyebrow">${esc(eyebrow)}</div><h2 id="modalTitle">${esc(title)}</h2></div><button id="closeModal" aria-label="Close dialog" class="close-btn">${icon('close')}</button></div><div class="modal-body">${body}</div>${actions}`;$('#modalLayer').hidden=false;document.body.classList.add('modal-open');$('#closeModal').addEventListener('click',closeModal);$('#modalDialog').focus();}
function openIntro(p){modal('Request an introduction','FOUNDRY CONNECTIONS',`<div class="modal-detail">You are composing a <strong>local demo request</strong> to ${esc(p.name)}. It will not be delivered to another person.</div><form id="introForm"><label for="introReason">Why would you like to connect?</label><select id="introReason" required><option value="Collaborate">Collaborate on a project</option><option value="Mentoring">Seek mentorship</option><option value="Hiring">Discuss hiring</option><option value="Investment">Discuss fundraising</option><option value="Learn">Learn about their experience</option></select><label for="introNote">Personal message</label><textarea id="introNote" minlength="10" maxlength="600" required placeholder="Hi! I'd love to connect because..."></textarea><div class="modal-actions"><button type="button" class="secondary-btn" id="cancelIntro">Cancel</button><button class="primary-btn" type="submit">Save demo request ${icon('arrow','sm')}</button></div></form>`);
 $('#cancelIntro').addEventListener('click',closeModal);$('#introForm').addEventListener('submit',e=>{e.preventDefault();const note=$('#introNote').value.trim();if(note.length<10)return;state.requests.push({id:Date.now(),to:p.id,reason:$('#introReason').value,note,createdAt:new Date().toISOString(),status:'local-demo-only'});save('foundry-demo-requests',state.requests);closeModal();announce('Introduction request saved locally. Nothing was sent.');if(state.profile?.id===p.id)openProfile(p.id,false);});}
function privacyModal(){modal('Privacy by design','FOUND RY NETWORKS · PREVIEW',`<p>This prototype uses fictional sample people and does not connect to WhatsApp, LinkedIn, email, or any membership system.</p><p>Real members should be invited to claim and confirm their own profiles. Phone numbers, email addresses, relationships, and precise locations should be private by default, with explicit controls for sharing.</p><p>Demo bookmarks and draft introduction requests are saved only in this browser's local storage. No backend is connected.</p><div class="modal-detail">Next-stage implementation: member authentication, Supabase row-level security, consent history, profile export and deletion, admin approval, and audit logs.</div>`);}
$('#privacyBtn').addEventListener('click',privacyModal);$('#aboutBtn').addEventListener('click',()=>modal('A world of builders','FOUNDRY NETWORKS · PROTOTYPE',`<p>A functional visual prototype of a member and alumni discovery platform, inspired by Foundry's classical aesthetic.</p><p>Try dragging the globe, selecting a city marker, filtering industries, searching for people by expertise, opening full profiles, and drafting an introduction request.</p><div class="modal-detail">All sample profiles are invented. This preview is not an official Foundry deployment and has no live AI or external contact enrichment.</div>`));
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modalLayer').hidden)closeModal();else if(!$('#drawerLayer').hidden)closeProfile();}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!$('#modalLayer').hidden)closeModal();if(!$('#drawerLayer').hidden)closeProfile();$('#searchInput').focus();}});
handleHash();
