import type {Movie,Info} from './types'
export const examples:Movie[]=[
  {id:157336,title:'Interstellar',year:'2014'},
  {id:27205,title:'Inception',year:'2010'},
  {id:20453,title:'3 Idiots',year:'2009'},
  {id:360814,title:'Dangal',year:'2016'},
  {id:438631,title:'Dune',year:'2021'},
  {id:841,title:'Dune',year:'1984'}
]
export const sample:Record<number,Info>={
  157336:{runtime:169,genres:['Adventure','Drama','Science Fiction'],trailer:'LY19rHKAaAg',imdb:'tt0816692',score:8.7,rt:'73%',groups:{flatrate:['Netflix','Prime Video'],rent:['Apple TV']}},
  27205:{imdb:'tt1375666',score:8.8,rt:'87%',groups:{buy:['Apple TV']}},
  20453:{runtime:171,genres:['Drama','Comedy'],directors:['Rajkumar Hirani'],score:8.4,groups:{flatrate:['Prime Video'],ads:['JioHotstar']}},
  360814:{groups:{free:['Sample TV']}}
}


