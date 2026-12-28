// One entry per toy: folder name = date. The list and the build both read this file.
const DAYS = {
  '2026-12-29': { swarm: '떼 몰기', fuse: '둘을 합치면', chain: '딱 하나만 건드리기', bet: '백 명 미끄럼틀',
    draw: '그리면 달린다', stick: '던지면 붙는다', pile: '죽으면 쌓인다',
    slap: '뺨 때리기', wall: '벽 구멍에 몸 맞추기', gulp: '삼켰다 뱉기', legs: '다리 집어 걷기' },
};
if (typeof module !== 'undefined') module.exports = DAYS;
