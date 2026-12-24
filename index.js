require('dotenv').config();

const {Octokit} = require('@octokit/core');
const {legacyRestEndpointMethods} = require('@octokit/plugin-rest-endpoint-methods');
const OctokitWithGists = Octokit.plugin(legacyRestEndpointMethods);
const fetch = require('node-fetch');

// GitHub Gists env variables
const {
	GIST_ID,
	GH_TOKEN,
	TG_BOT_NAME,
	TG_BOT_SECRET
} = process.env;

const octokit = new OctokitWithGists({ auth: `token ${GH_TOKEN}` }) // Instantiate Octokit

const getOldData = async () => {
	const gist = await octokit.gists.get({ gist_id: GIST_ID });
	return JSON.parse(gist.data.files['gh-followers.json'].content);
};

const getNewData = async () => {
	let newData = [];
	let page = 1;
	while (true) {
		const list = (
				await fetch('https://api.github.com/users/AnandChowdhary/followers?per_page=100&page='+(page++))
				.then(res => res.json())
			).map(fol => fol.login);

		if (list.length == 0) {
			break;
		}

		newData = newData.concat(list);
	}
	return newData;
};

const compareData = (oldData, newData) => ({
	removed: oldData.filter(fol => newData.indexOf(fol) === -1),
	added: newData.filter(fol => oldData.indexOf(fol) === -1)
});

const notify = async (changes, followerCount) => {
	let message = '';
	message += `Number of followers: ${followerCount}`;

	if (changes.removed.length > 0) {
		message += '\n\nUnfollowed by:\n';
		message += changes.removed.map(fol => `- <https://github.com/${fol}|${fol}>`).join('\n');
	}
	if (changes.added.length > 0) {
		message += '\n\nNew followers:\n';
		message += changes.added.map(fol => `- <https://github.com/${fol}|${fol}>`).join('\n');
	}

	await fetch(`https://hooks.slack.com/services/${process.env.SLACK_WEBHOOK}`, {
		method: 'POST',
		body: JSON.stringify({
			username: "followers-tracker",
			icon_url: "https://cdn3.iconfinder.com/data/icons/inficons/512/github.png",
			text: message
		}),
		headers: {
			'Content-Type': 'application/json'
		}
	});
};

const putNewData = async newData => {
	await octokit.gists.update({
		gist_id: GIST_ID,
		files: {
			'gh-followers.json': {
				content: JSON.stringify(newData, null, '  ')
			}
		}
	});
};

const main = async () => {
	const oldData = await getOldData();
	const newData = await getNewData();

	const changes = compareData(oldData, newData);
	if (changes.removed.length + changes.added.length === 0) return;

	await notify(changes, newData.length);
	await putNewData(newData);
};

(async () => await main())();
