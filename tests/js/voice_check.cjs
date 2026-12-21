// Голос → ход: каждая фраза распознавателя (с типичными ошибками) даёт нужный ход. Запуск: node tests/js/voice_check.cjs
const fs=require('fs'); const vm=require('vm'); const path=require('path');
process.chdir(path.resolve(__dirname,'..','..'));
const ctx={console}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('lib/chess.js','utf8')+'\n'+fs.readFileSync('src/voice.js','utf8')+'\nthis.Chess=Chess;this.vxDecide=vxDecide;this.vxCommand=vxCommand;',ctx);
const cases=[
 ['', ['е2 е4'],'e4'],['', ['E2 E4'],'e4'],['', ['е четыре'],'e4'],['',['конь эф три'],'Nf3'],['',['Конь F3'],'Nf3'],['',['конь ф3'],'Nf3'],
 ['',['конь си три'],'Nc3'],['',['конь цэ три'],'Nc3'],['',['конь це 3'],'Nc3'],['',['пешка где четыре'],'d4'],['',['дэ четыре'],'d4'],['',['d4'],'d4'],
 ['',['же три'],'g3'],['',['конь аж 3'],'Nh3'],['',['конь наш три'],'Nh3'],['',['пешка вэ 4'],'b4'],['',['бэ четыре'],'b4'],
 ['',['что-то непонятное'],null],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',['слон цэ четыре'],'Bc4'],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',['слон си 4'],'Bc4'],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',['конь бьёт е пять','конь бьет е 5'],'Nxe5'],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',['рокировка'],'O-O'],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',['короткая рокировка'],'O-O'],
 ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',['ферзь е два'],'Qe2'],
 ['rnbqkbnr/ppp2ppp/8/3pp3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',['е бьёт дэ пять','е бьет д5'],'exd5'],
 ['8/P7/8/8/8/8/6k1/4K3 w - - 0 1',['а восемь ферзь'],'a8=Q+'],
 ['8/P7/8/8/8/8/6k1/4K3 w - - 0 1',['а восемь превращение в коня'],'a8=N'],
 ['', ['knight f three'],'Nf3'],
 ['', ['ферзь дэ один дэ три'],'illegal'], ['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',['конь е5'],'illegal'],
 ['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',['конь бьёт е пять'],'illegal'], ['',['bishop to c4'],'illegal'],
 ['',['сыграю е4 нет стоп'],null], ['',['е четыре или дэ четыре'],null], ['',['пешка бьёт е4'],'illegal'],['',['e two e four'],'e4'],['',['pawn to d four'],'d4'],
];
let fail=0;
for(const [fen,alts,want] of cases){ const g=fen?new ctx.Chess(fen):new ctx.Chess(); const d=ctx.vxDecide(g,alts);
  const got=d.kind==='one'?d.move.san:d.kind==='choose'?'?'+d.moves.map(m=>m.san).join('/'):d.kind==='illegal'?'illegal':null;
  const ok=got===want; if(!ok){ fail++; console.log('FAIL',alts[0],'→',got,'(want',want+')'); } }
console.log(fail?'голос: '+fail+' провалов':'голос: '+cases.length+' фраз — все ходы верные');
const cmds=['повтори','позиция','сдаюсь','стоп','ходы'].map(x=>ctx.vxCommand(x)).join(',');
if(cmds!=='repeat,position,resign,stop,moves'){ fail++; console.log('FAIL commands',cmds); }
process.exit(fail?1:0);
