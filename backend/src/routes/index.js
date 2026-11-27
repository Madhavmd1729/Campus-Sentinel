// Integrated API registry. Original AI upload/analyse endpoints remain intact.
import { Router } from 'express';
import healthRoutes from './health.routes.js';
import videoRoutes from './video.routes.js';
import aiRoutes from './ai.routes.js';
import { authRoutes } from '../security/auth.routes.js';
import { reportRoutes } from '../security/reports.routes.js';
import { adminRoutes } from '../security/admin.routes.js';
import { incidentRoutes, notificationRoutes, analyticsRoutes } from '../security/incident.routes.js';
import { authenticate, allow, sameOriginWrite, bad } from '../security/auth.js';
const router=Router();
router.use(sameOriginWrite);
router.use('/health',healthRoutes);
router.use('/auth',authRoutes);
router.use('/reports',reportRoutes);
router.use('/admin',authenticate,adminRoutes);
router.use('/incidents',incidentRoutes);
router.use('/notifications',notificationRoutes);
router.use('/analytics',analyticsRoutes);
router.use('/videos',authenticate,allow('admin'),videoRoutes);
router.use('/ai',authenticate,allow('admin'),aiRoutes);
// Translate validation/authorization errors from the security extension into safe JSON.
router.use((err,req,res,next)=>{
  if(err.status && Number.isInteger(err.status) && err.status>=400 && err.status<500)
    return res.status(err.status).json({error:{code:err.status===403?'FORBIDDEN':err.status===401?'UNAUTHORIZED':'REQUEST_INVALID',message:err.message}});
  if(err.code===11000)return res.status(409).json({error:{code:'DUPLICATE',message:'A record with that identifier already exists'}});
  if(err.name==='ValidationError'||err.name==='CastError')return res.status(400).json({error:{code:'VALIDATION_ERROR',message:'Invalid record data'}});
  next(err);
});
export default router;
