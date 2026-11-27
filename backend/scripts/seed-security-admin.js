// Run from backend/: node scripts/seed-security-admin.js
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../src/security/models.js';
import { hashPassword } from '../src/security/auth.js';
async function run(){
  const { MONGODB_URI, SECURITY_ADMIN_EMAIL, SECURITY_ADMIN_PASSWORD }=process.env;
  if(!MONGODB_URI||!SECURITY_ADMIN_EMAIL||!SECURITY_ADMIN_PASSWORD)throw Error('Set MONGODB_URI, SECURITY_ADMIN_EMAIL, SECURITY_ADMIN_PASSWORD in backend/.env');
  await mongoose.connect(MONGODB_URI);
  const existing=await User.findOne({email:SECURITY_ADMIN_EMAIL.toLowerCase()});
  if(existing){
    if(existing.role!=='admin')throw Error('Configured admin email already belongs to a non-admin account; refusing to overwrite it');
    console.log('Administrator already exists; leaving its password unchanged.');
    return;
  }
  const passwordHash=await hashPassword(SECURITY_ADMIN_PASSWORD);
  await User.create({name:'Campus Administrator',email:SECURITY_ADMIN_EMAIL.toLowerCase(),passwordHash,role:'admin',canViewConfidential:true});
  console.log('Administrator created.');
}
run().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>mongoose.disconnect());
