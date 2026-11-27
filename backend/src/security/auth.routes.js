import { Router } from 'express';
import { User, Audit } from './models.js';
import { authenticate, maybeUser, hashPassword, passwordMatches, setSession, clearSession, safeUser, bad } from './auth.js';

export const authRoutes=Router();
const emailOk=e=>typeof e==='string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length<=250;
const tries=new Map();
function rateLimit(req, _res, next) {
  const key=req.ip||'unknown',now=Date.now(),v=tries.get(key)||{count:0,time:now};
  if(now-v.time>15*60*1000){v.count=0;v.time=now;}
  v.count++;tries.set(key,v);
  if(tries.size>20000)tries.clear();
  if(v.count>60) return next(bad(429,'Too many requests. Retry later.'));
  next();
}
authRoutes.post('/register',rateLimit,async(req,res)=>{
  const {name,email,password}=req.body||{};
  if(typeof name!=='string'||name.trim().length<2||name.length>100||!emailOk(email)) throw bad(400,'Valid name and email are required');
  const passwordHash=await hashPassword(password);
  try {
    const user=await User.create({name:name.trim(),email:email.toLowerCase(),passwordHash,role:'student'});
    setSession(res,user);
    res.status(201).json({user:safeUser(user)});
  } catch(e) {if(e.code===11000)throw bad(409,'Email already registered');throw e;}
});
authRoutes.post('/login',rateLimit,async(req,res)=>{
  const {email,password}=req.body||{};
  if(!emailOk(email)||typeof password!=='string') throw bad(401,'Invalid email or password');
  const user=await User.findOne({email:email.toLowerCase().trim(),active:true}).select('+passwordHash');
  if(!user || !await passwordMatches(password,user.passwordHash)) throw bad(401,'Invalid email or password');
  if(user.role==='guard') throw bad(403,'Security guards do not use the web portal');
  setSession(res,user);
  await Audit.create({actorId:user._id,action:'auth.login'});
  res.json({user:safeUser(user)});
});
authRoutes.post('/logout',async(req,res)=>{clearSession(res);res.json({ok:true});});
authRoutes.get('/me',authenticate,(req,res)=>res.json({user:safeUser(req.user)}));
