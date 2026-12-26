// 測試頁裡的一個畫面（平板或某支手機）。座位由外層的 test.js 給，不動到這台裝置記住的正式座位
import { startUI } from './ui.js';
import { api, img } from './net.js';
const mem = { 'gysl-seat': JSON.stringify(parent.seatFor?.(location.search) ?? null) };
const store = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; } };
Object.assign(window, startUI({ ...api, store, seats: parent.oneSeats, link: code => `${location.origin}/#${code}` }, img));
