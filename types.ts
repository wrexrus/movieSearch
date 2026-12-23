export type Movie={id:number,title:string,year:string,original?:string,votes?:number,poster?:string|null}
export type Info={runtime?:number,genres?:string[],trailer?:string,imdb?:string,score?:number,rt?:string,groups?:Record<string,string[]>,logos?:Record<string,string>,link?:string,ratingsError?:boolean,watchError?:boolean}
export type Saved={movie:Movie,info:Pick<Info,'groups'|'logos'|'link'>,watched?:boolean,rating?:number}
