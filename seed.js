const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const { createDatabase } = require('./db');

const USERS = ["Gohit", "Harsha", "Sashank", "Prasad", "Pavan"];

const TAGS = [
    "Cricket", "Movies", "F1", "Robotics", "Studies",
    "Technology", "Music", "Travel", "Food", "Fitness",
    "Gaming", "Science", "Art", "Fashion", "Photography",
    "Nature", "Books", "Sports", "Business", "Health"
];

// Map tags to better search queries to avoid issues like "cricket" showing the insect
const IMAGE_KEYWORD_MAP = {
    "Cricket": "cricket,match,sport",
    "F1": "formula1,racing",
    "Movies": "cinema,movie,theater",
    "Robotics": "robot,tech,robotics",
    "Studies": "studying,university,education",
    "Technology": "technology,computer",
    "Music": "concert,guitar,music",
    "Travel": "travel,destination",
    "Food": "delicious,food,restaurant",
    "Fitness": "gym,workout,fitness",
    "Gaming": "esports,videogame,gaming",
    "Science": "laboratory,science",
    "Art": "painting,artwork,art",
    "Fashion": "fashion,runway,style",
    "Photography": "camera,photographer",
    "Nature": "landscape,nature",
    "Books": "library,books",
    "Sports": "athletics,sports",
    "Business": "corporate,office,business",
    "Health": "wellness,health"
};

const NEWS_TEMPLATES = {
    "Cricket": [
        "Breaking News: India clinches an unbelievable victory in the final over of the T20 series! The spinners completely dictated the middle overs.",
        "Recent updates from the ICC indicate a major shift in the Test Championship points system ahead of the next cycle.",
        "Injury concerns pile up for the national squad as the star fast bowler is ruled out of the upcoming bilateral series.",
        "In latest cricket news, franchise leagues continue to dominate the calendar, raising questions about player workload management."
    ],
    "F1": [
        "Formula 1 Update: Red Bull brings a massive aero upgrade to the European leg, looking to secure their constructor's lead.",
        "Ferrari strategists face heat after another questionable pitstop call cost them a guaranteed podium finish.",
        "Driver market rumor: A major seat shake-up is expected for next season as multiple contracts expire at the end of the year.",
        "Latest tech analysis reveals how McLaren has managed to unlock serious straight-line speed with their new DRS wing."
    ],
    "Movies": [
        "Box Office Report: The highly anticipated sci-fi epic shattered opening weekend records globally.",
        "Oscar Buzz: Several indie films from recent festivals have emerged as strong contenders for Best Picture.",
        "Casting News: The lead role for the upcoming superhero reboot has finally been confirmed after months of speculation.",
        "Industry insights reveal streaming giants are cutting back on bloated budgets, focusing instead on high-quality scriptwriting."
    ],
    "Technology": [
        "Tech News: A major breakthrough in AI models allows them to run natively on smartphones without internet connectivity.",
        "The latest semiconductor report suggests that the global chip shortage is finally easing, leading to stable GPU prices.",
        "A large-scale cybersecurity vulnerability was patched today, affecting millions of older operating systems.",
        "Silicon Valley's newest startup aims to revolutionize battery life in wearables, boasting a 10x increase in standby time."
    ],
    "Robotics": [
        "Automation News: Boston Dynamics shows off a new robot capable of sorting warehouse packages 50% faster than current models.",
        "Medical robotics breakthrough: Surgeons successfully completed a highly complex remote surgery using 5G and haptic feedback arms.",
        "New legislation is being discussed to regulate the deployment of autonomous delivery drones in heavy urban environments.",
        "Researchers have developed soft robotic muscles that mimic human tissue, bringing us closer to lifelike prosthetics."
    ],
    "General": [
        "Latest updates in the {tag} industry reveal some surprising shifts in consumer behavior this quarter.",
        "Breaking: Key leaders in the {tag} sector met today to discuss the future outlook and potential regulatory changes.",
        "A new report highlights the growing impact of globalization on {tag}, showing massive year-over-year growth.",
        "The recent developments in {tag} have sparked a massive debate online about the direction the industry is heading."
    ]
};

function generateContent(tag) {
    let templates = NEWS_TEMPLATES[tag] || NEWS_TEMPLATES["General"];
    let template = templates[Math.floor(Math.random() * templates.length)];
    return template.replace(/\{tag\}/g, tag);
}

function generateTitle(tag) {
    const newsPrefixes = [
        "Latest News:", "Breaking:", "Update:", "Report:", "Industry Insight:"
    ];
    return `${newsPrefixes[Math.floor(Math.random() * newsPrefixes.length)]} ${tag} Developments`;
}

async function seed() {
    const { MYSQL_URL, MYSQL_SSL, SEED_DEMO_PASSWORD, NODE_ENV } = process.env;
    if (NODE_ENV === 'production' || !MYSQL_URL || !SEED_DEMO_PASSWORD
        || SEED_DEMO_PASSWORD.length < 6 || Buffer.byteLength(SEED_DEMO_PASSWORD) > 72) {
        throw new Error('Seeding needs a local MYSQL_URL and a SEED_DEMO_PASSWORD of 6 to 72 bytes.');
    }
    const url = new URL(MYSQL_URL);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
        throw new Error('Seed only a local, empty database.');
    }
    const db = createDatabase(MYSQL_URL, { tls: MYSQL_SSL !== 'false' });
    try {
        await db.initialize();
        const password = await bcrypt.hash(SEED_DEMO_PASSWORD, 10);
        const users = USERS.map(username => ({
            id: randomUUID(), username, email: `${username.toLowerCase()}@example.test`, password,
        }));
        const posts = users.flatMap(({ id, username }) => TAGS.map(tag => {
            const keyword = encodeURIComponent(IMAGE_KEYWORD_MAP[tag] || tag);
            return {
                title: generateTitle(tag),
                content: `${generateContent(tag)}\n\nReporting for BlogSphere by ${username}.`,
                author: username,
                authorId: id,
                tags: [tag],
                createdAt: new Date(Date.now() - Math.random() * 10000000000),
                imageUrl: Math.random() > 0.4
                    ? `https://loremflickr.com/800/400/${keyword}?lock=${Math.floor(Math.random() * 1000)}`
                    : null,
            };
        }));
        await db.importData(users, posts, { requireEmpty: true });
        console.log(`Seeded ${posts.length} posts for ${users.length} local demo accounts.`);
    } finally {
        await db.close();
    }
}

seed().catch(error => {
    console.error('Seeding failed:', error.code ?? error.message);
    process.exitCode = 1;
});
