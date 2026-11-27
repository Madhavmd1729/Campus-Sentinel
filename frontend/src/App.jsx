import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import { get } from './security/api.js';
import { PortalLayout, Login, Register, ErrorPage, Loading, Access } from './security/Portal.jsx';
import { StudentPage, ReportForm, AnonymousPage } from './security/Reports.jsx';
import { IncidentList, IncidentDetail } from './security/Incidents.jsx';
import { CaretakerPage, ManagementPage, AnalyticsPage } from './security/Operations.jsx';

function Home({user}) {return <Navigate replace to={{admin:'/dashboard',student:'/student',caretaker:'/caretaker'}[user.role]||'/login'}/>}
export default function App() {
  const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
  useEffect(()=>{get('/auth/me').then(r=>setUser(r.user)).catch(()=>setUser(null)).finally(()=>setLoading(false))},[]);
  if(loading)return <main className="cs-auth"><Loading/></main>;
  return <Routes>
    <Route path="/login" element={user?<Home user={user}/>:<Login onLogin={setUser}/>}/>
    <Route path="/register" element={user?<Home user={user}/>:<Register onLogin={setUser}/>}/>
    <Route path="/anonymous" element={<AnonymousPage/>}/>
    <Route element={user?<PortalLayout user={user} onLogout={()=>setUser(null)}/>:<Navigate to="/login" replace/>}>
      <Route index element={<Home user={user||{role:'student'}}/>}/>
      <Route path="dashboard" element={<Access user={user} roles={['admin']}><DashboardPage/></Access>}/>
      <Route path="ai-alerts" element={<Access user={user} roles={['admin']}><IncidentsPage/></Access>}/>
      <Route path="incidents" element={<IncidentList/>}/>
      <Route path="incidents/:id" element={<IncidentDetail/>}/>
      <Route path="student" element={<Access user={user} roles={['student']}><StudentPage/></Access>}/>
      <Route path="report" element={<Access user={user} roles={['student']}><ReportForm/></Access>}/>
      <Route path="caretaker" element={<Access user={user} roles={['caretaker']}><CaretakerPage/></Access>}/>
      <Route path="management" element={<Access user={user} roles={['admin']}><ManagementPage/></Access>}/>
      <Route path="analytics" element={<Access user={user} roles={['admin']}><AnalyticsPage/></Access>}/>
    </Route>
    <Route path="*" element={<ErrorPage/>}/>
  </Routes>;
}
