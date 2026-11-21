/** Dependency-free WebGL globe with precise orthographic latitude/longitude projection.
 * Offline Earth texture comes from local Basemap/GSHHS coastline data.
 */
const PI=Math.PI, RAD=PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vert=`attribute vec2 a_pos; void main(){gl_Position=vec4(a_pos,0.,1.);}`;
const frag=`precision highp float;
uniform vec2 u_resolution; uniform float u_lon; uniform float u_lat; uniform float u_scale; uniform sampler2D u_texture;
const float PI=3.141592653589793;
void main(){
 vec2 p=(gl_FragCoord.xy-.5*u_resolution)/(min(u_resolution.x,u_resolution.y)*.44*u_scale);
 float d=dot(p,p);
 if(d>1.0){gl_FragColor=vec4(0.);return;}
 float z=sqrt(max(0.,1.-d));
 float lat=asin(clamp(p.y*cos(u_lat)+z*sin(u_lat),-1.,1.));
 float lon=u_lon+atan(p.x,z*cos(u_lat)-p.y*sin(u_lat));
 vec2 uv=vec2(fract(lon/(2.*PI)+.5),clamp(lat/PI+.5,0.001,.999));
 vec3 earth=texture2D(u_texture,uv).rgb;
 vec3 normal=vec3(p,z);
 float light=clamp(dot(normal,normalize(vec3(-.37,.58,1.0))),0.,1.);
 float shade=mix(.62,1.08,light);
 float rim=pow(1.-z,3.);
 vec3 color=earth*shade+vec3(.22,.17,.11)*rim*.27;
 // Very faint cartographic grid reinforces a physical, etched globe.
 float lg=abs(fract((lon+PI)/(PI/6.))-.5);
 float lt=abs(fract((lat+PI*.5)/(PI/12.))-.5);
 float lines=(1.-smoothstep(.0,.014,lg))+(1.-smoothstep(.0,.014,lt));
 color=mix(color,vec3(.51,.42,.31),min(lines*.12,.13));
 color+=vec3(.07,.06,.04)*pow(z,10.);
 float alpha=smoothstep(0.,.018,1.-sqrt(d));
 gl_FragColor=vec4(color,alpha);
}`;
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function pointOnSphere(lat,lng){return {x:Math.cos(lat)*Math.sin(lng),y:Math.sin(lat),z:Math.cos(lat)*Math.cos(lng)};}
export class MarbleGlobe{
  constructor({canvas,overlay,zone,tooltip,locations,onPick}){
    Object.assign(this,{canvas,overlay,zone,tooltip,locations,onPick});
    this.centerLon=-31*RAD;this.centerLat=18*RAD;this.scale=.97;this.rotating=true;this.showLines=true;
    this.lastTime=0;this.interactionUntil=0;this.dragging=null;this.hovered=null;this.selectedCity=null;
    this.ctx=overlay.getContext('2d');this.gl=null;this.failed=false;this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.initGL();this.resize();
    this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(zone);
    zone.addEventListener('pointerdown',e=>this.pointerDown(e));zone.addEventListener('pointermove',e=>this.pointerMove(e));
    zone.addEventListener('pointerup',e=>this.pointerUp(e));zone.addEventListener('pointercancel',e=>this.pointerUp(e));
    zone.addEventListener('pointerleave',()=>{if(!this.dragging){this.hovered=null;this.tooltip.hidden=true;}});
    zone.addEventListener('wheel',e=>{e.preventDefault();this.scale=clamp(this.scale-e.deltaY*.0005,.72,1.16);this.interactionUntil=performance.now()+3500;},{passive:false});
    document.addEventListener('visibilitychange',()=>{this.lastTime=0});
    this.frame=requestAnimationFrame(t=>this.render(t));
  }
  initGL(){
    try{
      const gl=this.canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
      if(!gl)throw Error('No WebGL');
      const program=gl.createProgram();gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      const a=gl.getAttribLocation(program,'a_pos');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([215,196,166,255]));
      const image=new Image();image.src='/foundry/earth-texture.jpg';image.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);gl.generateMipmap(gl.TEXTURE_2D);};
      this.gl=gl;this.program=program;this.uniforms={resolution:gl.getUniformLocation(program,'u_resolution'),lon:gl.getUniformLocation(program,'u_lon'),lat:gl.getUniformLocation(program,'u_lat'),scale:gl.getUniformLocation(program,'u_scale'),texture:gl.getUniformLocation(program,'u_texture')};
    }catch(e){console.warn('Globe WebGL unavailable; using illustrated fallback.',e);this.failed=true;this.fallbackCanvas();}
  }
  fallbackCanvas(){
    this.fallbackCtx=this.canvas.getContext('2d');
    this.fallbackImage=new Image();this.fbLast=0;
    this.fbSize=380;this.fbSurface=document.createElement('canvas');this.fbSurface.width=this.fbSize;this.fbSurface.height=this.fbSize;
    this.fbCtx=this.fbSurface.getContext('2d');
    this.fallbackImage.onload=()=>{
      const tex=document.createElement('canvas');tex.width=this.fallbackImage.naturalWidth;tex.height=this.fallbackImage.naturalHeight;
      const tc=tex.getContext('2d',{willReadFrequently:true});tc.drawImage(this.fallbackImage,0,0);
      try{this.fbPixels=tc.getImageData(0,0,tex.width,tex.height).data;this.fbTexW=tex.width;this.fbTexH=tex.height;}
      catch(e){console.warn('Texture access unavailable for 2D globe fallback',e);}
    };
    this.fallbackImage.src='/foundry/earth-texture.jpg';
  }
  resize(){
    const rect=this.zone.getBoundingClientRect();const dpr=Math.min(devicePixelRatio||1,1.7);this.w=rect.width;this.h=rect.height;this.dpr=dpr;
    for(const c of [this.canvas,this.overlay]){c.width=Math.round(this.w*dpr);c.height=Math.round(this.h*dpr);c.style.width=this.w+'px';c.style.height=this.h+'px';}
    if(this.ctx)this.ctx.setTransform(dpr,0,0,dpr,0,0);
    if(this.gl)this.gl.viewport(0,0,this.canvas.width,this.canvas.height);
  }
  project(lat,lng,altitude=1){
    const a=lat*RAD,d=lng*RAD-this.centerLon,c=Math.cos(a),sinD=Math.sin(d),cosD=Math.cos(d),sinCenter=Math.sin(this.centerLat),cosCenter=Math.cos(this.centerLat);
    const x=c*sinD,y=Math.sin(a)*cosCenter-c*cosD*sinCenter,z=Math.sin(a)*sinCenter+c*cosD*cosCenter;
    const r=Math.min(this.w,this.h)*.44*this.scale*altitude;
    return {x:this.w/2+x*r,y:this.h/2-y*r,z:z*altitude,visible:z>0};
  }
  projectXYZ(v,altitude=1){const x=v.x*Math.cos(this.centerLon)-v.z*Math.sin(this.centerLon);const z=v.x*Math.sin(this.centerLon)+v.z*Math.cos(this.centerLon);const y=v.y*Math.cos(this.centerLat)-z*Math.sin(this.centerLat);const front=v.y*Math.sin(this.centerLat)+z*Math.cos(this.centerLat);const r=Math.min(this.w,this.h)*.44*this.scale*altitude;return {x:this.w/2+x*r,y:this.h/2-y*r,z:front};}
  markSelected(city){this.selectedCity=city;const loc=this.locations.find(l=>l.city===city);if(loc){this.centerLon=loc.lng*RAD;this.centerLat=clamp(loc.lat*RAD,-.8,.8);this.interactionUntil=performance.now()+7000;}}
  reset(){this.centerLon=-31*RAD;this.centerLat=18*RAD;this.scale=.97;this.interactionUntil=0;this.selectedCity=null;}
  pointerDown(e){if(e.button!==0)return;this.dragging={x:e.clientX,y:e.clientY,lon:this.centerLon,lat:this.centerLat,moved:0};try{this.zone.setPointerCapture(e.pointerId)}catch{}this.interactionUntil=performance.now()+6000;}
  pointerMove(e){const rect=this.zone.getBoundingClientRect();const px=e.clientX-rect.left,py=e.clientY-rect.top;
    if(this.dragging){const dx=e.clientX-this.dragging.x,dy=e.clientY-this.dragging.y;this.dragging.moved=Math.max(this.dragging.moved,Math.abs(dx)+Math.abs(dy));this.centerLon=this.dragging.lon-dx*.0056;this.centerLat=clamp(this.dragging.lat+dy*.0045,-1.28,1.28);this.tooltip.hidden=true;return;}
    let match=null,dist=18;for(const loc of this.locations){const p=this.project(loc.lat,loc.lng);const d=Math.hypot(p.x-px,p.y-py);if(p.visible&&d<dist){dist=d;match=loc;}}
    this.hovered=match;this.zone.style.cursor=match?'pointer':'grab';if(match){this.tooltip.hidden=false;this.tooltip.textContent=match.city+' · '+match.count+' sample '+(match.count===1?'builder':'builders');this.tooltip.style.left=Math.min(px+15,this.w-170)+'px';this.tooltip.style.top=Math.max(12,py-33)+'px';}else this.tooltip.hidden=true;
  }
  pointerUp(e){if(!this.dragging)return;const moved=this.dragging.moved;this.dragging=null;try{this.zone.releasePointerCapture(e.pointerId)}catch{}if(moved<8){const bounds=this.zone.getBoundingClientRect(),mx=e.clientX-bounds.left,my=e.clientY-bounds.top;let match=null,dist=20;for(const loc of this.locations){const p=this.project(loc.lat,loc.lng);const d=Math.hypot(p.x-mx,p.y-my);if(p.visible&&d<dist){match=loc;dist=d;}}if(match)this.onPick?.(match.city);}this.interactionUntil=performance.now()+4800;}
  render(t){this.frame=requestAnimationFrame(t2=>this.render(t2));if(document.hidden)return;
    if(this.lastTime&&this.rotating&&!this.reduced&&!this.dragging&&t>this.interactionUntil){this.centerLon+=(t-this.lastTime)*.000026;}
    this.lastTime=t;
    if(this.gl){const gl=this.gl,u=this.uniforms;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);gl.uniform2f(u.resolution,this.canvas.width,this.canvas.height);gl.uniform1f(u.lon,this.centerLon);gl.uniform1f(u.lat,this.centerLat);gl.uniform1f(u.scale,this.scale);gl.uniform1i(u.texture,0);gl.drawArrays(gl.TRIANGLES,0,6)}else this.renderFallback(t);
    this.renderLinesAndMarkers(t);
  }
  renderFallback(t){
    const c=this.fallbackCtx;if(!c)return;
    if(this.fbLast&&t-this.fbLast<40)return;this.fbLast=t;
    const w=this.canvas.width,h=this.canvas.height;
    if(!this.fbPixels){c.clearRect(0,0,w,h);c.save();c.beginPath();c.arc(w/2,h/2,Math.min(w,h)*.44*this.scale,0,PI*2);c.clip();
      const gradient=c.createRadialGradient(w*.4,h*.3,0,w*.55,h*.6,w*.58);gradient.addColorStop(0,'#f6e2c7');gradient.addColorStop(1,'#a98667');c.fillStyle=gradient;c.fillRect(0,0,w,h);c.restore();return;}
    const n=this.fbSize,tc=this.fbCtx,pixels=this.fbPixels,tw=this.fbTexW,th=this.fbTexH;
    const frame=tc.createImageData(n,n),dst=frame.data,r=n*.44*this.scale,sc=Math.sin(this.centerLat),cc=Math.cos(this.centerLat);
    const lon0=this.centerLon;
    for(let y=0;y<n;y++){
      const py=(n*.5-y-.5)/r;
      for(let x=0;x<n;x++){
        const px=(x+.5-n*.5)/r,rr=px*px+py*py,i=(y*n+x)*4;
        if(rr>=1){dst[i+3]=0;continue;}
        const z=Math.sqrt(1-rr),latitude=Math.asin(clamp(py*cc+z*sc,-1,1)),longitude=lon0+Math.atan2(px,z*cc-py*sc);
        const u=((longitude/(2*PI)+.5)%1+1)%1,v=clamp(.5-latitude/PI,0,1);
        const tx=Math.min(tw-1,Math.floor(u*tw)),ty=Math.min(th-1,Math.floor(v*th)),s=(ty*tw+tx)*4;
        const light=Math.max(0,Math.min(1,(px*(-.37)+py*.58+z*1)/1.217));
        const shade=.62+.46*light,rim=.27*Math.pow(1-z,3);
        dst[i]=clamp(pixels[s]*shade+56*rim,0,255);
        dst[i+1]=clamp(pixels[s+1]*shade+44*rim,0,255);
        dst[i+2]=clamp(pixels[s+2]*shade+28*rim,0,255);
        dst[i+3]=Math.round(clamp((1-Math.sqrt(rr))/.018,0,1)*255);
      }
    }
    tc.putImageData(frame,0,0);c.clearRect(0,0,w,h);c.drawImage(this.fbSurface,0,0,w,h);
  }
  renderLinesAndMarkers(t){
    const c=this.ctx;c.clearRect(0,0,this.w,this.h);if(!this.w)return;
    const spots=this.locations;
    // Every route is an actual great-circle curve above the globe, not an SVG decoration.
    if(this.showLines){const origin=spots.find(x=>x.city==='San Francisco')||spots[0];for(const loc of spots){if(loc.city===origin.city)continue;this.route(c,origin,loc,t);}}
    for(const loc of spots){const p=this.project(loc.lat,loc.lng);if(!p.visible)continue;const sel=loc.city===this.selectedCity,hover=loc===this.hovered;const radius=sel?6.5:hover?6:4;
      c.save();c.shadowColor='#6de94e';c.shadowBlur=hover||sel?23:13;c.fillStyle=sel?'#aeff75':'#79f85b';c.beginPath();c.arc(p.x,p.y,radius,0,PI*2);c.fill();c.restore();c.beginPath();c.arc(p.x,p.y,radius+3,0,PI*2);c.strokeStyle=sel?'rgba(170,255,111,.85)':'rgba(230,255,180,.6)';c.lineWidth=1;c.stroke();
      if(sel){c.font='600 11px Arial,sans-serif';c.fillStyle='#6f4f30';c.fillText(loc.city,p.x+11,p.y-10);}
    }
  }
  route(c,a,b,t){const v1=pointOnSphere(a.lat*RAD,a.lng*RAD),v2=pointOnSphere(b.lat*RAD,b.lng*RAD);
    const dot=clamp(v1.x*v2.x+v1.y*v2.y+v1.z*v2.z,-1,1),omega=Math.acos(dot),sin=Math.sin(omega)||1;
    let open=false;c.save();c.lineWidth=1.1;c.strokeStyle='rgba(94,226,66,.70)';c.shadowColor='rgba(102,251,76,.7)';c.shadowBlur=7;c.beginPath();
    for(let i=0;i<=65;i++){const f=i/65,w1=Math.sin((1-f)*omega)/sin,w2=Math.sin(f*omega)/sin;const p=this.projectXYZ({x:v1.x*w1+v2.x*w2,y:v1.y*w1+v2.y*w2,z:v1.z*w1+v2.z*w2},1+.19*Math.sin(PI*f));
      if(p.z>0){if(!open)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);open=true;}else if(open){c.stroke();c.beginPath();open=false;}
    }if(open)c.stroke();c.restore();
  }
  destroy(){cancelAnimationFrame(this.frame);this.ro?.disconnect();}
}
