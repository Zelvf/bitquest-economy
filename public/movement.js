// Shared collision and movement. Only the authoritative tick can change the world or grant rewards.
globalThis.stepBody=function(p,i,dt,{collide,pond}){
 const {max,hypot,cos,sin,floor}=Math
 p.sneak=!!i.sneak
 const f=+!!i.w-!!i.s,r=+!!i.d-!!i.a,v=(p.sneak?1.35:i.run&&f>0?7:4.5)*dt/max(1,hypot(f,r))
 const dx=(cos(p.yaw)*r+sin(p.yaw)*f)*v,dz=(sin(p.yaw)*r-cos(p.yaw)*f)*v
 const supported=(x,z)=>!p.sneak||!p.ground||i.jump||collide(x,p.y-.55,z)
 if(supported(p.x+dx,p.z)&&!collide(p.x+dx,p.y,p.z))p.x+=dx
 if(supported(p.x,p.z+dz)&&!collide(p.x,p.y,p.z+dz))p.z+=dz
 if(i.jump&&p.ground)p.vy=8.2
 p.vy=max(-18,p.vy-22*dt)
 let y=p.y+p.vy*dt;p.ground=false
 if(collide(p.x,y,p.z)){if(p.vy<0){p.y=floor(y)+1;p.ground=true}p.vy=0}else p.y=y
 if(pond(p.x,p.z)<1&&p.y<4.62){p.y=4.62;p.ground=true;p.vy=0}
}
