#version 300 es
precision highp float;
uniform float uLayer;
uniform int uCells;
out vec4 made;
vec3 slope(ivec3 i){
  uvec3 v=uvec3((i+uCells*4)%uCells)*uvec3(1597334673u,3812015801u,2798796415u);
  uint n=v.x^v.y^v.z;n=(n^(n>>15u))*2246822519u;n=(n^(n>>13u))*3266489917u;n^=n>>16u;
  float z=float(n&65535u)/32767.5-1.0,a=float(n>>16u)/65535.0*6.2831853;
  return vec3(cos(a),sin(a),0.0)*sqrt(1.0-z*z)+vec3(0.0,0.0,z);
}
void main(){
  vec3 x=vec3(gl_FragCoord.xy,uLayer+0.5)*float(uCells)/CUBE;
  ivec3 i=ivec3(floor(x));
  vec3 f=fract(x),u=f*f*f*(f*(f*6.0-15.0)+10.0),du=30.0*f*f*(f*(f-2.0)+1.0);
  float value=0.0;vec3 grad=vec3(0.0);
  for(int k=0;k<8;k++){
    ivec3 c=ivec3(k&1,(k>>1)&1,k>>2);
    vec3 e=vec3(c),g=slope(i+c),w=mix(1.0-u,u,e),dw=du*(e*2.0-1.0);
    float d=dot(g,f-e);
    value+=w.x*w.y*w.z*d;
    grad+=w.x*w.y*w.z*g+vec3(dw.x*w.y*w.z,w.x*dw.y*w.z,w.x*w.y*dw.z)*d;
  }
  made=vec4(grad*STEEP,value*1.95);
}
