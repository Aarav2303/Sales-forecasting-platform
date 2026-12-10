import { API_BASE } from './baseUrl';
import axios from 'axios';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

export default api;