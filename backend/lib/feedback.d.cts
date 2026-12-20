export type FeedbackData={kind:string;body:string;email:string|null};
export type FeedbackStore={metrics?():Promise<unknown[]|null>;submit(data:FeedbackData,key:string):Promise<boolean>;list(status?:string,cursor?:string):Promise<unknown[]>;update(id:string,status:string):Promise<boolean>};
export function createHandler(options:{store:FeedbackStore;adminToken?:string;rateSecret?:string;origins:string[];notify?:((data:FeedbackData)=>Promise<void>)|null}):(request:Request)=>Promise<Response>;
export function createNtfyNotifier(topic?:string,fetchImpl?:typeof fetch):((data:{kind:string;body:string})=>Promise<void>)|null;
