export type MetricStore={increment(event:string):Promise<void>;recordMiss(term:string):Promise<void>;missSummary():Promise<{term:string;count:number}[]>;summary():Promise<unknown[]>};
export function createMetricHandler(options:{enabled:boolean;store:Partial<MetricStore>&Pick<MetricStore,'increment'>}):(request:Request)=>Promise<Response>;
export function createMetricStore(prisma:unknown):MetricStore;
export function cleanMissTerm(input:unknown):string;
