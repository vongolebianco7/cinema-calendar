import {createMetricStore} from './metrics.cjs';
import {prisma} from './prisma';
import {createHandler,createNtfyNotifier} from './feedback.cjs';
import {createFeedbackStore} from './feedback-store.cjs';
const store={...createFeedbackStore(prisma),metrics:async()=>{if(process.env.FEATURE_METRICS_ENABLED!=='true')return null;try{const ms=createMetricStore(prisma),rows=await ms.summary(),misses=await ms.missSummary().catch(()=>[]);return [...rows,...misses.map((m:{term:string;count:number})=>({day:'',event:'search_miss',term:m.term,count:m.count}))];}catch{return null;}}};
export const feedbackHandler=createHandler({store,adminToken:process.env.FEEDBACK_ADMIN_TOKEN,rateSecret:process.env.FEEDBACK_RATE_SECRET,
 origins:['https://cinelva.app','https://cinema-calendar.pages.dev'],notify:createNtfyNotifier(process.env.NTFY_TOPIC)});
