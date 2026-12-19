import api from './axios';

export const startInterview = (type) => {
  return api.post('/interview/start', { type });
};

export const submitAnswer = (interviewId, questionId, answer, requestId) => {
  return api.post(`/interview/${interviewId}/answer`, { questionId, answer, requestId });
};

export const submitCodingSolution = (interviewId, submission) => {
  return api.post(`/interview/${interviewId}/coding-submission`, submission);
};

export const endInterviewAfterTimeout = (interviewId) => {
  return api.post(`/interview/${interviewId}/timeout`);
};

export const getReport = (interviewId) => {
  return api.get(`/interview/${interviewId}/report`);
};

export const getInterviewHistory = () => api.get('/interview/history');

export const getAdminOverview = () => api.get('/interview/admin/overview');

export const uploadResume = (formData) => api.post('/profile/resume', formData);

export const updateProfile = (profile) => api.put('/profile', profile);