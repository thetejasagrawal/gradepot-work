#version 300 es
// A print that color can come into (print.js). One black-and-white picture, the same one in color, and a small
// gray picture that says when color comes to each point. Everything outside the print is black.
precision highp float;
uniform vec2 uRes;            // the canvas, in its own pixels
uniform vec4 uBox;            // where the print lies: left, top, width, height
uniform sampler2D uSilver,uColored,uOrder,uTable,uWarm;
uniform float uThere;         // the whole print, 1 to nothing
uniform float uOpen;          // 0 to 1: the print comes out of the dark, its lights first
uniform float uColor,uSoft;   // 0 to 1: color comes in, in its order; how gently one place follows another
uniform float uEven;          // 0 to 1: a fixed table instead, over everything at once
uniform float uHand;          // how much the visitor's hand may bring up
uniform vec4 uFade;           // the print thins out to the left between x and y, and to the bottom between z and w
uniform vec4 uDark;           // a shade for words: full at xy, gone at zw, in shares of the canvas
uniform float uDarkness;
uniform vec4 uGlobe;          // the globe under this canvas shows through: x, y, radius, how much
out vec4 frag;

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}

// A picture a little larger than its own points keeps its edges: nine readings done as five (Catmull-Rom)
float crisp(vec2 at){
  vec2 size=vec2(textureSize(uSilver,0)),s=at*size,c=floor(s-0.5)+0.5,f=s-c;
  if(length(fwidth(s))>1.9)return texture(uSilver,at,-0.5).r;
  vec2 w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f);
  vec2 w=w1+w2,o=(c+w2/w)/size,a=(c-1.0)/size,b=(c+2.0)/size;
  float sum=textureLod(uSilver,o,0.0).r*w.x*w.y+textureLod(uSilver,vec2(o.x,a.y),0.0).r*w.x*w0.y+textureLod(uSilver,vec2(o.x,b.y),0.0).r*w.x*w3.y
    +textureLod(uSilver,vec2(a.x,o.y),0.0).r*w0.x*w.y+textureLod(uSilver,vec2(b.x,o.y),0.0).r*w3.x*w.y;
  return max(sum/(w.x*w.y+w.x*(w0.y+w3.y)+w.y*(w0.x+w3.x)),0.0);
}
// how far a thing that starts at `from` and takes `soft` has come
float reached(float along,float from,float soft){return smoothstep(0.0,1.0,(along*(1.0+soft)-from)/soft);}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y),at=(px-uBox.xy)/uBox.zw;
  vec3 c=vec3(0.0);
  float grain=hash(gl_FragCoord.xy)-0.5;
  if(uOpen>0.0&&all(greaterThan(at,vec2(0.0)))&&all(lessThan(at,vec2(1.0)))){
    float silver=crisp(at),near=textureLod(uSilver,at,4.0).r,light=mix(silver,near,0.6);
    vec3 color=texture(uColored,at,-0.5).rgb;
    // the fine drawing is the same in both prints, and sharper in the silver one: it is lent to the other
    vec2 fine=vec2(textureSize(uSilver,0));
    float lod=max(log2(max(length(dFdx(at)*fine),length(dFdy(at)*fine)))-0.5,log2(fine.x/float(textureSize(uColored,0).x)));
    color+=silver-textureLod(uSilver,at,max(lod,0.0)).r;

    // the order has 256 steps: a grain of noise as large as one of them hides them
    float come=reached(uColor,texture(uOrder,at).r+grain*0.006,uSoft);
    float warm=smoothstep(0.0,1.0,texture(uWarm,px/uRes).r*1.75-(1.0-light)*0.75)*uHand;
    float all_=1.0-(1.0-come)*(1.0-warm);
    c=mix(vec3(silver),color,all_);
    // where color is just arriving there is a little more light
    c+=color*all_*(1.0-all_)*0.55;
    if(uEven>0.0)c=mix(c,texture(uTable,at,-0.5).rgb,uEven);

    c*=reached(uOpen,1.0-sqrt(light),0.6)*uThere;
    if(uFade.y>uFade.x)c*=smoothstep(uFade.x,uFade.y,px.x);
    if(uFade.w>uFade.z)c*=1.0-smoothstep(uFade.z,uFade.w,px.y);
    vec2 way=uDark.zw-uDark.xy;
    float far=dot(px/uRes-uDark.xy,way)/max(dot(way,way),1e-4);
    c*=1.0-uDarkness*(1.0-smoothstep(0.0,1.0,far));
    // one that begins below the top of the screen comes out of the black there
    if(uBox.y>1.0)c*=smoothstep(0.0,0.12,at.y);
    // behind the bar it is darker, but a lamp up there still shines
    c*=mix(0.4+0.6*smoothstep(0.35,0.9,light),1.0,smoothstep(0.0,0.13,px.y/uRes.y));
  }
  // the globe stands in front of the print, and its light falls on it
  float d=length(px-uGlobe.xy)-uGlobe.z;
  float globe=uGlobe.w*(1.0-smoothstep(-0.75,0.75,d)),glow=uGlobe.w*exp(-max(d,0.0)/(uGlobe.z*0.16))*0.92;
  c+=grain*0.014*step(0.001,max(c.r,max(c.g,c.b)));
  // a print that has gone leaves the light behind it as it is
  frag=vec4(clamp(c,0.0,1.0)*(1.0-globe),(1.0-max(globe,glow))*smoothstep(0.0,0.3,uOpen));
}
