// The photograph layer: three clean backdrops and one moon, lit by a single light value.
window.makeSky = async (canvas, onLost, onRestored) => {
  const gl = canvas.getContext('webgl', {alpha: false, antialias: false});
  if (!gl) return null;
  if (gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < 9) return null;   // shader needs 9 samplers; some Android GPUs allow only 8
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `
precision ${gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision ? 'highp' : 'mediump'} float;
uniform vec2 res; uniform float dpr;
uniform sampler2D p1,p2,p3,m1,m2,m3,s1,s2,s3;
uniform vec3 at;          // poster's top left corner on screen, and scale
uniform vec3 fade;        // how present each backdrop is
uniform vec3 moon;        // x, y, radius of the travelling moon
uniform vec3 mix3;        // which moon it is now
uniform float light;      // 0 dark .. 1 full
uniform float front;      // how far down the page the light has reached
uniform float rest;       // 1 when the scene is exactly the poster
uniform vec4 frame;       // top, height of the poster's text area
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// poster pixels; past the side edges the last clouds stretch out and fade
vec3 shot(sampler2D t,vec2 q,vec3 base){
  vec2 uv=q/vec2(1125.,2000.);
  float o=max(max(-uv.x,uv.x-1.),0.),oy=max(max(-uv.y,uv.y-1.),0.);
  vec2 k=vec2(clamp(uv.x,.004,.996),clamp(uv.y,.002,.998));
  vec3 c=texture2D(t,k).rgb;
  if(o>0.||oy>0.){
    vec3 b=vec3(0.);for(int i=-4;i<=4;i++)b+=texture2D(t,k+vec2(0.,float(i)*.007)).rgb;
    c=mix(c,b/9.,smoothstep(0.,.03,o+oy));
  }
  return mix(c,base,smoothstep(0.,.75,o));
}
vec3 plate(sampler2D t,vec2 q,vec3 home,vec3 base){
  float d=length(q-home.xy)/home.z;
  return shot(t,q,base)*(1.-.75*exp(-d*d*d*d));   // no ghost where the moon was
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr;
  vec2 q=(p-at.xy)/at.z;
  vec3 c=vec3(0.),B1=vec3(.0275,.0314,.0482)*.6,B2=vec3(.0118,.0157,.0314)*.6,B3=vec3(.0224,.0381,.0812)*.6;
  if(fade.x>0.)c+=fade.x*plate(p1,q,vec3(435.,730.,148.),B1);
  if(fade.y>0.)c+=fade.y*plate(p2,q,vec3(419.,1184.,149.),B2);
  if(fade.z>0.)c+=fade.z*plate(p3,q,vec3(567.,1036.,187.),B3);
  vec2 v=(p-moon.xy)/moon.z; float d=length(v);
  float area=.5-.5*cos(light*3.1416);
  // the shade slides off the page from top to bottom, sooner near the moon
  float y=(p.y-frame.x)/frame.y;
  float lit=smoothstep(-.12,.2,front-y+.16*exp(-d*.8));
  vec3 tint=mix3.x*vec3(.86,.88,1.)+mix3.y*vec3(1.,.95,.86)+mix3.z*vec3(1.,.6,.22);
  c*=mix(.42,1.,lit);
  // halo, leaning towards the lit side
  vec2 h=v+vec2(0.,(1.-light)*.75);
  float hd=max(length(h)-mix(.35,.95,light),0.);
  c+=tint*(.17*exp(-hd*2.1)+.05*exp(-hd*.7))*mix(.25,1.,area)*(1.-.85*mix3.z*smoothstep(.6,1.,light)*smoothstep(.25,-.35,v.y));
  // the moon
  float a=1.-smoothstep(1.-1.6/moon.z,1.+.4/moon.z,d);
  if(a>0.){
    vec2 uv=v/2.08+.5;
    vec3 A=texture2D(m1,uv).rgb,B=texture2D(m2,v/2.08*.982+.5).rgb,C=texture2D(m3,uv).rgb;
    // third moon: rises whole and orange, then the poster's cloud closes over its top
    float veil=max(smoothstep(-.3,-.8,v.y),smoothstep(.0,.35,light*1.9-1.0-(v.y+1.)*.25));
    float seen=smoothstep(.1,.4,max(C.r,max(C.g,C.b)));   // sky shows through the cloud, no hard disc
    C=mix(pow(B,vec3(1.25))*vec3(1.22,.82,.34),C,veil);
    vec3 t=A*mix3.x*1.08+B*mix3.y*1.05+C*mix3.z*1.05;
    float phi=(1.-light)*2.95, z=sqrt(max(0.,1.-d*d));
    float s=smoothstep(-.05,.3,-v.y*sin(phi)+z*cos(phi));
    s=mix(s,1.,smoothstep(.8,1.,light));
    a*=1.-mix3.z*veil*(1.-seen)*smoothstep(.55,.98,d);
    c=mix(c,t*mix(.035,1.,s)+tint*.012,a);
  }
  if(rest>0.){   // settle on the untouched photograph
    vec3 o=fade.x*shot(s1,q,B1)+fade.y*shot(s2,q,B2)+fade.z*shot(s3,q,B3);
    c=mix(c,o,rest);
  }
  c+=(hash(gl_FragCoord.xy)-.5)*.008;
  gl_FragColor=vec4(c,1.);
}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const imgs = await Promise.all(['plate1','plate2','plate3','moon1','moon2','moon3','scene1','scene2','scene3'].map(async n => {
    const i = new Image(); i.src = ART[n];
    await i.decode().catch(() => new Promise(r => i.complete ? r() : (i.onload = i.onerror = r)));
    return i; }));
  let U;
  const setup = () => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'a');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = n => gl.getUniformLocation(pr, n);
    imgs.forEach((im, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(U(['p1','p2','p3','m1','m2','m3','s1','s2','s3'][i]), i);
    });
  };
  setup();
  let last;
  const draw = s => {
    last = s;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U('res'), W, H); gl.uniform1f(U('dpr'), dpr);
    gl.uniform3fv(U('at'), s.at); gl.uniform1f(U('rest'), s.rest); gl.uniform3fv(U('fade'), s.fade);
    gl.uniform3fv(U('moon'), s.moon); gl.uniform3fv(U('mix3'), s.mix);
    gl.uniform1f(U('light'), s.light); gl.uniform1f(U('front'), s.front);
    gl.uniform4f(U('frame'), s.top, s.height, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (onLost) onLost(); });
  canvas.addEventListener('webglcontextrestored', () => { try { setup(); if (onRestored) onRestored(draw); if (last) draw(last); } catch (e) { if (onLost) onLost(); } });
  // Self-test: texImage2D can fail silently (GPU OOM) and sample black with no
  // exception. Draw the lit poster once and read a pixel; if black, fall back.
  try {
    draw({at: [0, 0, Math.max(canvas.clientWidth, 1) / 1125], fade: [1, 0, 0], moon: [-1e4, -1e4, 1],
          mix: [1, 0, 0], light: 1, front: 2, rest: 1, top: 0, height: Math.max(canvas.clientHeight, 1)});
    const px = new Uint8Array(4);
    gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (gl.getError() || gl.isContextLost() || px[0] + px[1] + px[2] < 3) return null;
  } catch (e) { return null; }
  return draw;
};
