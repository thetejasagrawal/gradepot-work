#version 300 es
// Lays what was drawn small over the screen. How far each point is from the light's edge came along with
// it, so the edge is cut again here at full size, with clean color from either side of it
precision highp float;
uniform sampler2D uSmall;
uniform vec2 uRes,uUsed,uTexel;   // the screen; how much of the small picture is used; one of its pixels
uniform float uMore,uSeed;        // how many pixels here to one there
out vec4 frag;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec2 at=gl_FragCoord.xy/uRes*uUsed,lo=uTexel*0.5,hi=uUsed-uTexel*0.5;
  #define READ(p) texture(uSmall,clamp(p,lo,hi))
  vec4 c=READ(at);
  vec3 e=c.rgb;
  c.a=c.a*16.0-8.0;
  if(abs(c.a)<2.0){
    vec2 n=vec2(READ(at+vec2(uTexel.x,0.0)).a-READ(at-vec2(uTexel.x,0.0)).a,READ(at+vec2(0.0,uTexel.y)).a-READ(at-vec2(0.0,uTexel.y)).a)*16.0;
    float l=length(n);
    if(l>0.5){
      n=n/l*uTexel;
      vec3 in_=READ(at-n*max(1.3+c.a,0.0)).rgb,out_=READ(at+n*max(1.3-c.a,0.0)).rgb;
      e=mix(out_,in_,1.0-smoothstep(-0.75,0.75,c.a*uMore));
    }
  }
  float g=hash(gl_FragCoord.xy+uSeed)+hash(gl_FragCoord.xy+uSeed+91.7)-1.0,l=dot(e,vec3(0.3,0.6,0.1));
  e+=g*(0.006+0.026*sqrt(max(l,0.0))*(1.0-l));
  frag=vec4(e,1.0);
}
