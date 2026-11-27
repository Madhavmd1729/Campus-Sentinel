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
  if(existing)throw Error('Admin email already exists; refusing to overwrite account');
  const passwordHash=await hashPassword(SECURITY_ADMIN_PASSWORD);
  await User.create({name:'Campus Administrator',email:SECURITY_ADMIN_EMAIL.toLowerCase(),passwordHash,role:'admin',canViewConfidential:true});
  console.log('Administrator created. Remove SECURITY_ADMIN_PASSWORD from the environment after seeding.');
}
run().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>mongoose.disconnect());
