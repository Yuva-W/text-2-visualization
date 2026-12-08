import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import Quiz from "../src/models/Quiz.js";
import QuizAttempt from "../src/models/QuizAttempt.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const DEFAULT_SESSION = "demo-session";
const DEFAULT_QUIZ_COUNT = 12;
const DEFAULT_ATTEMPTS_PER_QUIZ = 2;
const DEFAULT_ACCURACY = 0.8;
const DEFAULT_DAYS = 14;
const QUIZ_PREFIX = "seed-quiz-";
const ATTEMPT_PREFIX = "seed-attempt-";

// A small, fact-checked question bank. Seeding reads from this bank instead of
// calling the model so it is free, deterministic, and safe to run offline.
const QUIZ_TEMPLATES = [
    {
        slug: "python-foundations",
        title: "Python Foundations",
        topic: "Python basics",
        threadId: "demo-bubble-sort-explained",
        language: "en",
        questions: [
            {
                prompt: 'What does nums[1] return when nums = [10, 20, 30]?',
                options: ["10", "20", "30", "An IndexError"],
                correctIndex: 1,
                explanation:
                    "Python uses zero-based indexing, so index 1 is the second item, 20.",
                concept: "List indexing",
            },
            {
                prompt: "Which keyword defines a function in Python?",
                options: ["func", "def", "function", "lambda"],
                correctIndex: 1,
                explanation:
                    "Functions are declared with def. lambda creates an anonymous function expression.",
                concept: "Functions",
            },
            {
                prompt: "What does list(range(3)) produce?",
                options: ["[1, 2, 3]", "[0, 1, 2]", "[0, 1, 2, 3]", "[3]"],
                correctIndex: 1,
                explanation:
                    "range(3) starts at 0 and stops before 3, so it yields 0, 1, 2.",
                concept: "Loops and range",
            },
            {
                prompt:
                    'How do you read the value for key "Ada" in ages = {"Ada": 36}?',
                options: [
                    'ages["Ada"]',
                    "ages.Ada()",
                    "ages(Ada)",
                    "ages->Ada",
                ],
                correctIndex: 0,
                explanation:
                    "Dictionary values are read with square brackets and the key.",
                concept: "Dictionaries",
            },
            {
                prompt: 'What is len("hello")?',
                options: ["4", "5", "6", "It depends on the font"],
                correctIndex: 1,
                explanation:
                    "len returns the number of characters; hello has five.",
                concept: "Strings",
            },
        ],
    },
    {
        slug: "sorting-algorithms",
        title: "Sorting Algorithms",
        topic: "Data structures",
        threadId: "demo-bubble-sort-animation",
        language: "en",
        questions: [
            {
                prompt: "Bubble sort repeatedly compares which elements?",
                options: [
                    "The first and last elements",
                    "Adjacent elements",
                    "Random pairs",
                    "Only the pivot and its neighbours",
                ],
                correctIndex: 1,
                explanation:
                    "Each pass walks the list comparing neighbouring pairs and swapping when they are out of order.",
                concept: "Bubble sort",
            },
            {
                prompt: "What is bubble sort's worst-case time complexity?",
                options: ["O(log n)", "O(n)", "O(n log n)", "O(n²)"],
                correctIndex: 3,
                explanation:
                    "In the worst case, bubble sort makes roughly n² comparisons.",
                concept: "Complexity",
            },
            {
                prompt: "A stable sort preserves what?",
                options: [
                    "The relative order of equal keys",
                    "The original memory addresses",
                    "Only the largest element",
                    "The number of comparisons",
                ],
                correctIndex: 0,
                explanation:
                    "Stable sorting keeps equal elements in their original relative order.",
                concept: "Stability",
            },
            {
                prompt:
                    "After the first full bubble-sort pass, where is the largest element?",
                options: [
                    "At the start",
                    "In the middle",
                    "At the end",
                    "It has been removed",
                ],
                correctIndex: 2,
                explanation:
                    "The largest value bubbles along the pass and finishes at the end.",
                concept: "Bubble sort passes",
            },
            {
                prompt:
                    "Which search needs sorted input to run in O(log n)?",
                options: [
                    "Linear search",
                    "Binary search",
                    "Breadth-first search",
                    "Depth-first search",
                ],
                correctIndex: 1,
                explanation:
                    "Binary search halves the remaining range each step, which requires sorted data.",
                concept: "Binary search",
            },
        ],
    },
    {
        slug: "dbms-transactions",
        title: "Database Transactions",
        topic: "DBMS",
        threadId: "demo-dbms-transaction-states",
        language: "en",
        questions: [
            {
                prompt: "In ACID, what does the A stand for?",
                options: ["Atomicity", "Availability", "Aggregation", "Access"],
                correctIndex: 0,
                explanation:
                    "Atomicity means a transaction is all-or-nothing.",
                concept: "ACID",
            },
            {
                prompt: "What does COMMIT do?",
                options: [
                    "Deletes the table",
                    "Makes the transaction's changes permanent",
                    "Starts a new transaction",
                    "Rolls back uncommitted work",
                ],
                correctIndex: 1,
                explanation:
                    "COMMIT persists the transaction's changes in the database.",
                concept: "Commit",
            },
            {
                prompt: "What does ROLLBACK do?",
                options: [
                    "Undoes uncommitted changes",
                    "Creates a backup",
                    "Commits every change",
                    "Locks the whole database forever",
                ],
                correctIndex: 0,
                explanation:
                    "ROLLBACK returns the database to its state before the transaction.",
                concept: "Rollback",
            },
            {
                prompt: "What does isolation protect against?",
                options: [
                    "Power failures",
                    "Interference between concurrent transactions",
                    "Slow disk reads",
                    "Missing indexes",
                ],
                correctIndex: 1,
                explanation:
                    "Isolation keeps concurrently running transactions from observing each other's partial work.",
                concept: "Isolation",
            },
            {
                prompt:
                    "A transaction that violates a constraint and cannot continue should be...",
                options: [
                    "Committed anyway",
                    "Aborted and rolled back",
                    "Left open indefinitely",
                    "Duplicated",
                ],
                correctIndex: 1,
                explanation:
                    "The transaction is aborted so its partial changes do not remain.",
                concept: "Aborted transactions",
            },
        ],
    },
    {
        slug: "water-cycle",
        title: "The Water Cycle",
        topic: "Science",
        threadId: "demo-water-cycle-diagram",
        language: "en",
        questions: [
            {
                prompt:
                    "What process turns liquid surface water into water vapour?",
                options: [
                    "Condensation",
                    "Evaporation",
                    "Precipitation",
                    "Collection",
                ],
                correctIndex: 1,
                explanation:
                    "Heat from the sun gives water molecules enough energy to escape as vapour.",
                concept: "Evaporation",
            },
            {
                prompt: "What is it called when water vapour cools into droplets?",
                options: [
                    "Condensation",
                    "Transpiration",
                    "Runoff",
                    "Infiltration",
                ],
                correctIndex: 0,
                explanation:
                    "Cooling vapour condenses around tiny particles to form clouds and droplets.",
                concept: "Condensation",
            },
            {
                prompt: "Rain, snow, sleet, and hail are all forms of what?",
                options: [
                    "Evaporation",
                    "Precipitation",
                    "Condensation",
                    "Sublimation",
                ],
                correctIndex: 1,
                explanation:
                    "Precipitation is water falling from clouds to the ground.",
                concept: "Precipitation",
            },
            {
                prompt: "What process releases water vapour from plant leaves?",
                options: [
                    "Respiration",
                    "Transpiration",
                    "Photosynthesis",
                    "Fermentation",
                ],
                correctIndex: 1,
                explanation:
                    "Transpiration is the loss of water vapour through small openings in leaves.",
                concept: "Transpiration",
            },
            {
                prompt:
                    "Water flowing across the ground into rivers and lakes is called...",
                options: [
                    "Runoff",
                    "Condensation",
                    "Evaporation",
                    "Sublimation",
                ],
                correctIndex: 0,
                explanation:
                    "Runoff moves water downhill, eventually collecting in rivers, lakes, and oceans.",
                concept: "Runoff",
            },
        ],
    },
    {
        slug: "photosynthesis",
        title: "Photosynthesis",
        topic: "Biology",
        threadId: "demo-photosynthesis-mindmap",
        language: "en",
        questions: [
            {
                prompt: "Which organelle carries out photosynthesis?",
                options: [
                    "Mitochondrion",
                    "Chloroplast",
                    "Ribosome",
                    "Nucleus",
                ],
                correctIndex: 1,
                explanation:
                    "Chloroplasts contain the pigments and membranes used in photosynthesis.",
                concept: "Chloroplasts",
            },
            {
                prompt: "Which green pigment absorbs light for photosynthesis?",
                options: ["Melanin", "Chlorophyll", "Haemoglobin", "Keratin"],
                correctIndex: 1,
                explanation:
                    "Chlorophyll absorbs mainly red and blue light, reflecting green.",
                concept: "Chlorophyll",
            },
            {
                prompt: "Which gas do plants take in during photosynthesis?",
                options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"],
                correctIndex: 2,
                explanation:
                    "Carbon dioxide is a raw material for building glucose.",
                concept: "Inputs",
            },
            {
                prompt: "Which gas is released by photosynthesis?",
                options: ["Carbon dioxide", "Oxygen", "Methane", "Nitrogen"],
                correctIndex: 1,
                explanation:
                    "Oxygen is released when water is split in the light reactions.",
                concept: "Outputs",
            },
            {
                prompt: "Photosynthesis converts light energy into...",
                options: [
                    "Sound energy",
                    "Chemical energy",
                    "Nuclear energy",
                    "Electrical energy",
                ],
                correctIndex: 1,
                explanation:
                    "The energy is stored in chemical bonds, mainly in glucose.",
                concept: "Energy conversion",
            },
        ],
    },
    {
        slug: "french-revolution",
        title: "The French Revolution",
        topic: "History",
        threadId: "demo-french-revolution-timeline",
        language: "en",
        questions: [
            {
                prompt: "What happened on 14 July 1789 in Paris?",
                options: [
                    "The Bastille was stormed",
                    "Napoleon was crowned",
                    "The Declaration was signed",
                    "The monarchy was restored",
                ],
                correctIndex: 0,
                explanation:
                    "A crowd stormed the Bastille prison, a symbol of royal authority.",
                concept: "Storming of the Bastille",
            },
            {
                prompt:
                    "What did the Third Estate proclaim itself in June 1789?",
                options: [
                    "The National Assembly",
                    "The Holy Roman Empire",
                    "The Directory",
                    "The Estates General",
                ],
                correctIndex: 0,
                explanation:
                    "The Third Estate broke away and declared itself the National Assembly.",
                concept: "National Assembly",
            },
            {
                prompt:
                    "Which 1789 document declared men free and equal in rights?",
                options: [
                    "The Treaty of Versailles",
                    "The Declaration of the Rights of Man",
                    "The Napoleonic Code",
                    "The Magna Carta",
                ],
                correctIndex: 1,
                explanation:
                    "The Declaration of the Rights of Man and of the Citizen set out revolutionary principles.",
                concept: "Declaration of Rights",
            },
            {
                prompt: "Who led the Committee of Public Safety during the Reign of Terror?",
                options: [
                    "Louis XVI",
                    "Maximilien Robespierre",
                    "Napoleon Bonaparte",
                    "Marie Antoinette",
                ],
                correctIndex: 1,
                explanation:
                    "Robespierre was the dominant figure during the Reign of Terror.",
                concept: "Reign of Terror",
            },
            {
                prompt: "In which year did Napoleon seize power?",
                options: ["1789", "1793", "1799", "1815"],
                correctIndex: 2,
                explanation:
                    "Napoleon took power in the 1799 coup that ended the Directory.",
                concept: "Napoleon's rise",
            },
        ],
    },
    {
        slug: "http-networks",
        title: "HTTP and Networks",
        topic: "Computer networks",
        threadId: "demo-http-request-sequence",
        language: "en",
        questions: [
            {
                prompt: "What does DNS do?",
                options: [
                    "Encrypts web traffic",
                    "Maps domain names to IP addresses",
                    "Compresses images",
                    "Stores cookies",
                ],
                correctIndex: 1,
                explanation:
                    "DNS resolves human-readable names such as example.com to IP addresses.",
                concept: "DNS",
            },
            {
                prompt: "What does HTTP status 404 mean?",
                options: [
                    "Success",
                    "Redirect",
                    "Resource not found",
                    "Server error",
                ],
                correctIndex: 2,
                explanation:
                    "404 means the server could not find the requested resource.",
                concept: "Status codes",
            },
            {
                prompt: "Which HTTP method should retrieve data without changing server state?",
                options: ["GET", "POST", "PUT", "DELETE"],
                correctIndex: 0,
                explanation:
                    "GET is defined as a safe, read-only request.",
                concept: "HTTP methods",
            },
            {
                prompt: "What does HTTPS add to HTTP?",
                options: [
                    "Faster downloads",
                    "TLS encryption and server authentication",
                    "Automatic caching",
                    "Smaller headers",
                ],
                correctIndex: 1,
                explanation:
                    "HTTPS runs HTTP over TLS, protecting traffic and verifying the server.",
                concept: "HTTPS and TLS",
            },
            {
                prompt: "Which guarantee is central to TCP?",
                options: [
                    "Ordered, reliable delivery",
                    "Guaranteed low latency",
                    "No retransmissions",
                    "Broadcast delivery",
                ],
                correctIndex: 0,
                explanation:
                    "TCP acknowledges data and retransmits losses so bytes arrive reliably and in order.",
                concept: "TCP",
            },
        ],
    },
    {
        slug: "oop-design",
        title: "Object-Oriented Design",
        topic: "OOP",
        threadId: "demo-shapes-class-diagram",
        language: "en",
        questions: [
            {
                prompt: "A child class reusing members from a parent class is called...",
                options: [
                    "Inheritance",
                    "Composition",
                    "Encapsulation",
                    "Overloading",
                ],
                correctIndex: 0,
                explanation:
                    "Inheritance lets a class build on another class's members.",
                concept: "Inheritance",
            },
            {
                prompt: "Same method name, different behaviour in subclasses is called...",
                options: [
                    "Polymorphism",
                    "Serialization",
                    "Concurrency",
                    "Normalization",
                ],
                correctIndex: 0,
                explanation:
                    "Polymorphism lets one interface take different implementations.",
                concept: "Polymorphism",
            },
            {
                prompt: "Hiding internal state behind methods is called...",
                options: [
                    "Encapsulation",
                    "Inheritance",
                    "Recursion",
                    "Abstraction",
                ],
                correctIndex: 0,
                explanation:
                    "Encapsulation protects internal data and exposes controlled operations.",
                concept: "Encapsulation",
            },
            {
                prompt: "An abstract class...",
                options: [
                    "Cannot be instantiated directly",
                    "Has no methods",
                    "Cannot be inherited",
                    "Must be a singleton",
                ],
                correctIndex: 0,
                explanation:
                    "Abstract classes define shared structure for subclasses and are not instantiated themselves.",
                concept: "Abstract classes",
            },
            {
                prompt: "An interface primarily defines...",
                options: [
                    "A contract without an implementation",
                    "Private fields",
                    "Database tables",
                    "Memory addresses",
                ],
                correctIndex: 0,
                explanation:
                    "An interface names the operations a type must provide.",
                concept: "Interfaces",
            },
        ],
    },
    {
        slug: "quadratic-equations",
        title: "Quadratic Equations",
        topic: "Mathematics",
        threadId: "demo-quadratic-equations",
        language: "en",
        questions: [
            {
                prompt: "Which equation is in standard quadratic form?",
                options: [
                    "x² - 5x + 6 = 0",
                    "y = 2x + 1",
                    "x/2 + 3 = 0",
                    "x³ - 8 = 0",
                ],
                correctIndex: 0,
                explanation:
                    "Standard form is ax² + bx + c = 0, so x² - 5x + 6 = 0 fits with a = 1, b = -5, and c = 6.",
                concept: "Standard form",
            },
            {
                prompt:
                    "For x² - 5x + 6 = 0, what are a, b, and c?",
                options: [
                    "a = 1, b = 5, c = 6",
                    "a = 1, b = -5, c = 6",
                    "a = -5, b = 1, c = 6",
                    "a = 1, b = 6, c = -5",
                ],
                correctIndex: 1,
                explanation:
                    "Match each term to ax² + bx + c: a is 1, b is the coefficient of x (-5), and c is 6.",
                concept: "Coefficients",
            },
            {
                prompt: "Which expression gives the discriminant?",
                options: [
                    "b² - 4ac",
                    "2a / b",
                    "-b + c",
                    "b² + 4ac",
                ],
                correctIndex: 0,
                explanation:
                    "The discriminant is D = b² - 4ac. Its sign tells you how many real roots the equation has.",
                concept: "Discriminant",
            },
            {
                prompt:
                    "What is the discriminant of x² - 5x + 6 = 0?",
                options: ["-1", "1", "11", "49"],
                correctIndex: 1,
                explanation:
                    "D = (-5)² - 4(1)(6) = 25 - 24 = 1. Because D > 0, there are two distinct real roots.",
                concept: "Discriminant value",
            },
            {
                prompt: "What are the roots of x² - 5x + 6 = 0?",
                options: [
                    "x = 1 and x = 6",
                    "x = -2 and x = -3",
                    "x = 2 and x = 3",
                    "x = 0 and x = 5",
                ],
                correctIndex: 2,
                explanation:
                    "The equation factorises as (x - 2)(x - 3) = 0, so the roots are x = 2 and x = 3.",
                concept: "Roots",
            },
        ],
    },
    {
        slug: "newtons-laws",
        title: "Newton's Laws of Motion",
        topic: "Physics",
        threadId: "demo-newtons-laws",
        language: "en",
        questions: [
            {
                prompt: "The first law of motion is also called the law of...",
                options: [
                    "Inertia",
                    "Gravitation",
                    "Conservation of energy",
                    "Action and reaction",
                ],
                correctIndex: 0,
                explanation:
                    "The first law says an object keeps its state of rest or uniform motion unless a net force acts, which is the idea of inertia.",
                concept: "First law",
            },
            {
                prompt:
                    "According to F = ma, if the mass doubles while the force stays the same, the acceleration...",
                options: [
                    "Doubles",
                    "Halves",
                    "Stays the same",
                    "Becomes zero",
                ],
                correctIndex: 1,
                explanation:
                    "Acceleration is inversely proportional to mass when force is constant: a = F/m.",
                concept: "Second law",
            },
            {
                prompt:
                    "Newton's third law says action and reaction forces...",
                options: [
                    "Cancel on the same object",
                    "Act on different objects",
                    "Always point in the same direction",
                    "Only exist during collisions",
                ],
                correctIndex: 1,
                explanation:
                    "The equal and opposite pair acts on two different bodies, so the forces do not cancel on one object.",
                concept: "Third law",
            },
            {
                prompt:
                    "A passenger moves forward when a bus stops suddenly. Which law explains this?",
                options: [
                    "First law (inertia)",
                    "Second law (F = ma)",
                    "Third law (action–reaction)",
                    "Law of gravitation",
                ],
                correctIndex: 0,
                explanation:
                    "The passenger keeps moving forward because of inertia while the bus slows down.",
                concept: "Inertia example",
            },
            {
                prompt: "What is the SI unit of force?",
                options: ["Joule", "Watt", "Newton", "Pascal"],
                correctIndex: 2,
                explanation:
                    "One newton is the force needed to accelerate 1 kg at 1 m/s².",
                concept: "Units",
            },
        ],
    },
    {
        slug: "mitosis",
        title: "Mitosis",
        topic: "Biology",
        threadId: "demo-mitosis-stages",
        language: "en",
        questions: [
            {
                prompt: "Which sequence lists the stages of mitosis in order?",
                options: [
                    "Prophase → Metaphase → Anaphase → Telophase",
                    "Metaphase → Prophase → Telophase → Anaphase",
                    "Anaphase → Prophase → Metaphase → Telophase",
                    "Telophase → Anaphase → Metaphase → Prophase",
                ],
                correctIndex: 0,
                explanation:
                    "Mitosis proceeds prophase, metaphase, anaphase, then telophase, followed by cytokinesis.",
                concept: "Stage order",
            },
            {
                prompt:
                    "During which stage do chromosomes line up at the cell equator?",
                options: [
                    "Prophase",
                    "Metaphase",
                    "Anaphase",
                    "Telophase",
                ],
                correctIndex: 1,
                explanation:
                    "In metaphase, spindle fibres align the chromosomes along the middle of the cell.",
                concept: "Metaphase",
            },
            {
                prompt: "Sister chromatids separate during which stage?",
                options: [
                    "Prophase",
                    "Metaphase",
                    "Anaphase",
                    "Cytokinesis",
                ],
                correctIndex: 2,
                explanation:
                    "Anaphase pulls the separated chromatids to opposite poles of the cell.",
                concept: "Anaphase",
            },
            {
                prompt: "What forms during telophase?",
                options: [
                    "Two new nuclei",
                    "The spindle fibres only",
                    "Four daughter cells",
                    "A single chromosome",
                ],
                correctIndex: 0,
                explanation:
                    "Telophase rebuilds the nuclear envelope around each set of chromosomes, forming two nuclei.",
                concept: "Telophase",
            },
            {
                prompt: "What does cytokinesis do?",
                options: [
                    "Copies the DNA",
                    "Divides the cytoplasm into two daughter cells",
                    "Breaks down the nuclear envelope",
                    "Aligns chromosomes at the equator",
                ],
                correctIndex: 1,
                explanation:
                    "Cytokinesis splits the cytoplasm so each new nucleus ends up in its own daughter cell.",
                concept: "Cytokinesis",
            },
        ],
    },
    {
        slug: "supply-and-demand",
        title: "Supply and Demand",
        topic: "Economics",
        threadId: "demo-supply-and-demand",
        language: "en",
        questions: [
            {
                prompt: "In a typical market, the demand curve slopes...",
                options: [
                    "Downward, because buyers want less at higher prices",
                    "Upward, because buyers want more at higher prices",
                    "Vertically, because price is fixed",
                    "Horizontally, because quantity is fixed",
                ],
                correctIndex: 0,
                explanation:
                    "Demand falls as price rises, giving the demand curve its downward slope.",
                concept: "Demand curve",
            },
            {
                prompt: "The supply curve usually slopes...",
                options: [
                    "Downward, because sellers produce less at higher prices",
                    "Upward, because sellers are willing to supply more at higher prices",
                    "Vertically, because supply never changes",
                    "Horizontally, because price never changes",
                ],
                correctIndex: 1,
                explanation:
                    "Higher prices make production more profitable, so sellers offer more quantity.",
                concept: "Supply curve",
            },
            {
                prompt: "Market equilibrium occurs where...",
                options: [
                    "Demand is highest",
                    "Supply is highest",
                    "The demand and supply curves intersect",
                    "The price is zero",
                ],
                correctIndex: 2,
                explanation:
                    "At the intersection, quantity demanded equals quantity supplied at one price.",
                concept: "Equilibrium",
            },
            {
                prompt:
                    "If demand increases while supply stays the same, the equilibrium price...",
                options: [
                    "Rises",
                    "Falls",
                    "Stays exactly the same",
                    "Becomes zero",
                ],
                correctIndex: 0,
                explanation:
                    "A rightward shift in demand pushes the intersection to a higher price and quantity.",
                concept: "Demand shifts",
            },
            {
                prompt:
                    "At a price above the equilibrium price, the market has...",
                options: [
                    "A shortage",
                    "A surplus",
                    "No sellers",
                    "Perfect equality of supply and demand",
                ],
                correctIndex: 1,
                explanation:
                    "Quantity supplied exceeds quantity demanded, so unsold goods create a surplus.",
                concept: "Surplus",
            },
        ],
    },
];

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function normalizeInteger(value, fallback, min, max) {
    const number = Number(value);

    if (!Number.isFinite(number)) return fallback;

    return clamp(Math.round(number), min, max);
}

function normalizeAccuracy(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) return DEFAULT_ACCURACY;

    return clamp(number, 0, 1);
}

// Small deterministic PRNG so `--seed` produces the same demo data.
function createRandom(seed) {
    let state = (Number(seed) >>> 0) || 0x9e3779b9;

    return () => {
        state = (state + 0x6d2b79f5) >>> 0;

        let value = state;

        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(values, random) {
    const result = [...values];

    for (let index = result.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));

        [result[index], result[swapIndex]] = [
            result[swapIndex],
            result[index],
        ];
    }

    return result;
}

function scoreFor(total, accuracy, random) {
    if (total <= 0) return 0;

    if (accuracy >= 1) return total;

    if (accuracy <= 0) return 0;

    const expectedMisses = total * (1 - accuracy);
    // Vary each attempt around the requested accuracy so the dashboard shows
    // a believable mix of strong and weak attempts instead of one flat score.
    const jitter = (random() - 0.5) * 2.2;
    const misses = clamp(Math.round(expectedMisses + jitter), 0, total);

    return total - misses;
}

function buildAttemptResults(questions, score, random) {
    const indices = questions.map((_, index) => index);
    const correct = new Set(
        shuffle(indices, random).slice(0, clamp(score, 0, questions.length))
    );

    return questions.map((question, index) => ({
        concept: question.concept || "",
        correct: correct.has(index),
    }));
}

/**
 * Build quiz and attempt documents without touching the database. Exported so
 * the seed can be tested with a fixed clock and seed.
 */
export function buildQuizSeedData({
    sessionId = DEFAULT_SESSION,
    count = DEFAULT_QUIZ_COUNT,
    attemptsPerQuiz = DEFAULT_ATTEMPTS_PER_QUIZ,
    accuracy = DEFAULT_ACCURACY,
    days = DEFAULT_DAYS,
    seed = 1,
    now = Date.now(),
} = {}) {
    const quizCount = normalizeInteger(
        count,
        DEFAULT_QUIZ_COUNT,
        1,
        QUIZ_TEMPLATES.length
    );
    const attemptCount = normalizeInteger(
        attemptsPerQuiz,
        DEFAULT_ATTEMPTS_PER_QUIZ,
        1,
        10
    );
    const targetAccuracy = normalizeAccuracy(accuracy);
    const windowDays = normalizeInteger(days, DEFAULT_DAYS, 1, 90);
    const requestedSessionId = String(sessionId ?? "").trim();
    const cleanSessionId = (requestedSessionId || DEFAULT_SESSION).slice(
        0,
        100
    );
    const random = createRandom(seed);
    const templates = QUIZ_TEMPLATES.slice(0, quizCount);

    const quizzes = templates.map((template, index) => {
        const quizId = `${QUIZ_PREFIX}${template.slug}`;
        const questions = template.questions.map((question) => ({
            ...question,
            options: [...question.options],
        }));

        return {
            quizId,
            threadId: template.threadId,
            messageIndex: 1,
            sessionId: cleanSessionId,
            language: template.language,
            title: template.title,
            topic: template.topic,
            questions,
            createdAt: new Date(now - windowDays * DAY - index * HOUR),
        };
    });

    const quizBySlug = new Map(
        quizzes.map((quiz, index) => [templates[index].slug, quiz])
    );

    // Interleave attempts across quizzes so recent history is varied.
    const attempts = [];

    for (let slot = 0; slot < attemptCount; slot += 1) {
        for (const template of templates) {
            const quiz = quizBySlug.get(template.slug);
            const score = scoreFor(
                quiz.questions.length,
                targetAccuracy,
                random
            );
            const results = buildAttemptResults(
                quiz.questions,
                score,
                random
            );

            attempts.push({
                attemptId: `${ATTEMPT_PREFIX}${template.slug}-${slot + 1}`,
                quizId: quiz.quizId,
                sessionId: cleanSessionId,
                quizTitle: quiz.title,
                topic: quiz.topic,
                language: quiz.language,
                score,
                total: quiz.questions.length,
                results,
                // Filled in below once the total count is known.
                createdAt: new Date(now),
            });
        }
    }

    const step = Math.max(
        HOUR,
        Math.floor((windowDays * DAY) / Math.max(attempts.length, 1))
    );

    attempts.forEach((attempt, index) => {
        attempt.createdAt = new Date(
            now - (attempts.length - index) * step
        );
    });

    // Each quiz is created shortly before its first seeded attempt.
    for (const quiz of quizzes) {
        const firstAttempt = attempts.find(
            (attempt) => attempt.quizId === quiz.quizId
        );

        if (firstAttempt) {
            quiz.createdAt = new Date(firstAttempt.createdAt.getTime() - HOUR);
        }
    }

    return {
        quizzes,
        attempts,
        summary: summarizeAttempts(attempts),
        options: {
            sessionId: cleanSessionId,
            quizCount,
            attemptsPerQuiz: attemptCount,
            accuracy: targetAccuracy,
            days: windowDays,
        },
    };
}

export function summarizeAttempts(attempts) {
    const scoreTotal = attempts.reduce(
        (sum, attempt) => sum + attempt.score,
        0
    );
    const questionTotal = attempts.reduce(
        (sum, attempt) => sum + attempt.total,
        0
    );
    const scoreCounts = new Map();

    for (const attempt of attempts) {
        const key = `${attempt.score}/${attempt.total}`;
        scoreCounts.set(key, (scoreCounts.get(key) || 0) + 1);
    }

    return {
        attempts: attempts.length,
        averagePercent: questionTotal
            ? Math.round((scoreTotal / questionTotal) * 100)
            : 0,
        bestPercent: attempts.length
            ? Math.max(
                  ...attempts.map((attempt) =>
                      attempt.total
                          ? Math.round(
                                (attempt.score / attempt.total) * 100
                            )
                          : 0
                  )
              )
            : 0,
        scores: [...scoreCounts.entries()]
            .sort(([left], [right]) => right.localeCompare(left))
            .map(([score, count]) => ({ score, count })),
        topics: [...new Set(attempts.map((attempt) => attempt.topic))],
    };
}

export async function seedQuizProgress({
    reset = false,
    dryRun = false,
    log = console.log,
    ...options
} = {}) {
    const data = buildQuizSeedData(options);
    const { sessionId } = data.options;

    if (reset && !dryRun) {
        const [quizzes, attempts] = await Promise.all([
            Quiz.deleteMany({
                sessionId,
                quizId: { $regex: `^${QUIZ_PREFIX}` },
            }),
            QuizAttempt.deleteMany({
                sessionId,
                attemptId: { $regex: `^${ATTEMPT_PREFIX}` },
            }),
        ]);

        log(
            `Removed ${quizzes.deletedCount} seeded quiz(zes) and ${attempts.deletedCount} attempt(s).`
        );
    }

    if (!dryRun) {
        await Quiz.bulkWrite(
            data.quizzes.map((quiz) => ({
                updateOne: {
                    filter: { quizId: quiz.quizId },
                    update: { $set: quiz },
                    upsert: true,
                },
            }))
        );

        await QuizAttempt.bulkWrite(
            data.attempts.map((attempt) => ({
                updateOne: {
                    filter: { attemptId: attempt.attemptId },
                    update: { $set: attempt },
                    upsert: true,
                },
            }))
        );
    }

    return data;
}

function parseArgs(argv) {
    const options = {};

    for (let index = 0; index < argv.length; index += 1) {
        const token = argv[index];

        if (token === "--reset") {
            options.reset = true;
            continue;
        }

        if (token === "--dry-run") {
            options.dryRun = true;
            continue;
        }

        if (!token.startsWith("--")) continue;

        const [rawKey, inlineValue] = token.slice(2).split("=");
        const value = inlineValue ?? argv[++index];

        if (rawKey === "session") options.sessionId = value;
        if (rawKey === "count") options.count = value;
        if (rawKey === "attempts") options.attemptsPerQuiz = value;
        if (rawKey === "accuracy") options.accuracy = value;
        if (rawKey === "days") options.days = value;
        if (rawKey === "seed") options.seed = value;
    }

    return options;
}

function printSummary(data, { dryRun }) {
    const { summary, options } = data;
    const prefix = dryRun ? "Would seed" : "Seeded";

    console.log(
        `${prefix} ${data.quizzes.length} quiz(zes) and ${data.attempts.length} attempt(s) for session "${options.sessionId}".`
    );
    console.log(
        `Average ${summary.averagePercent}% · Best ${summary.bestPercent}% · Target ${
            Math.round(options.accuracy * 100)
        }%`
    );
    console.log(
        `Scores: ${summary.scores
            .map((entry) => `${entry.score} × ${entry.count}`)
            .join(", ")}`
    );
    console.log(`Topics: ${summary.topics.join(", ")}`);
    console.log("");
    console.log("To show this data in the app, open:");
    console.log(
        `  http://localhost:5173/?session=${encodeURIComponent(
            options.sessionId
        )}`
    );
    console.log("or run this in the browser console:");
    console.log(
        `  localStorage.setItem("t2v.sessionId", ${JSON.stringify(
            options.sessionId
        )}); location.reload();`
    );
    console.log("Then open the progress panel.");
}

async function main() {
    const args = parseArgs(process.argv.slice(2));

    if (!process.env.MONGO_URI) {
        console.error(
            "MONGO_URI is not set. Copy backend/.env.example to backend/.env first."
        );
        process.exitCode = 1;
        return;
    }

    if (!args.dryRun) {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 15000,
        });
        console.log(
            `Connected to MongoDB database "${mongoose.connection.name}".`
        );
    }

    try {
        const data = await seedQuizProgress({
            dryRun: args.dryRun,
            reset: args.reset,
            sessionId: args.sessionId,
            count: args.count,
            attemptsPerQuiz: args.attemptsPerQuiz,
            accuracy: args.accuracy,
            days: args.days,
            seed: args.seed,
        });

        printSummary(data, { dryRun: args.dryRun });
    } finally {
        if (!args.dryRun) {
            await mongoose.disconnect();
        }
    }
}

const isDirectRun =
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
