import { finish, think } from './ai.js?v=1';

addEventListener('message', ({ data }) => {
    postMessage({ job: data.job, act: finish(think(data.state, data.level, data.seed)) });
});
