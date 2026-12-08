// Example conversations used by the demo-history seeder. Every assistant
// visualization must pass the runtime Zod schema; that is enforced by
// backend/test/exampleThreads.test.js.
//
// Threads are ordered by recency for the sidebar (smallest minutesAgo first).

const bubbleSortSummary =
    "**What it does:** Sorts an array by repeatedly swapping adjacent values that are out of order. **How it works:** Compare each adjacent pair, swap them when the left value is larger, and repeat until a full pass makes no swaps. **Complexity:** O(n²) time and O(1) extra space. **Edge cases:** An empty or single-element array is already sorted, and the best case is O(n) when the loop stops after a swap-free pass.";

export const exampleThreads = [
    {
        threadId: "demo-quadratic-equations",
        minutesAgo: 10,
        messages: [
            {
                role: "user",
                content:
                    "Explain how to solve x² - 5x + 6 = 0 step by step for a Class 10 exam.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Solving a Quadratic Equation",
                    summary:
                        "For x² - 5x + 6 = 0, a = 1, b = -5, and c = 6. The discriminant is 1, so there are two distinct real roots: x = 2 and x = 3.",
                    diagram: {
                        diagramType: "flowchart",
                        mermaid:
                            'flowchart TD\n  A["Write ax² + bx + c = 0"] --> B["Identify a, b, c"]\n  B --> C["Compute D = b² - 4ac"]\n  C --> D{"D > 0?"}\n  D -->|"Yes"| E["Two distinct real roots"]\n  D -->|"No"| F{"D = 0?"}\n  F -->|"Yes"| G["One repeated real root"]\n  F -->|"No"| H["No real roots"]\n  E --> I["Use x = (-b ± √D) / 2a"]\n  G --> I',
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-newtons-laws",
        minutesAgo: 14,
        messages: [
            {
                role: "user",
                content:
                    "Explain Newton's three laws of motion with one everyday example for each.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "table",
                    language: "en",
                    title: "Newton's Laws of Motion",
                    summary:
                        "Newton's three laws explain inertia, F = ma, and action–reaction pairs. A book on a table, a loaded shopping cart, and a swimmer pushing water backwards are everyday examples.",
                    table: {
                        columns: ["Law", "What it says", "Everyday example"],
                        rows: [
                            [
                                "First law (inertia)",
                                "An object stays at rest or in uniform motion unless a net force acts on it.",
                                "A book stays on a table until you push it.",
                            ],
                            [
                                "Second law (F = ma)",
                                "The net force on an object equals its mass times its acceleration.",
                                "A loaded shopping cart needs more force to accelerate than an empty one.",
                            ],
                            [
                                "Third law (action–reaction)",
                                "Every action has an equal and opposite reaction.",
                                "A swimmer pushes water backwards and moves forwards.",
                            ],
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-mitosis-stages",
        minutesAgo: 17,
        messages: [
            {
                role: "user",
                content:
                    "Explain the stages of mitosis in order for a Class 10 biology revision.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "animation",
                    language: "en",
                    title: "The Stages of Mitosis",
                    summary:
                        "Mitosis has four main phases — prophase, metaphase, anaphase, and telophase — followed by cytokinesis, which splits the cytoplasm into two identical daughter cells.",
                    animation: {
                        animationType: "process",
                        mermaid:
                            'flowchart LR\n  A["Prophase"] --> B["Metaphase"]\n  B --> C["Anaphase"]\n  C --> D["Telophase"]\n  D --> E["Cytokinesis"]',
                        frames: [
                            {
                                caption:
                                    "Prophase: chromosomes condense and the nuclear envelope starts to break down.",
                                nodeIds: ["A"],
                            },
                            {
                                caption:
                                    "Metaphase: chromosomes line up at the cell equator and spindle fibres attach.",
                                nodeIds: ["B"],
                            },
                            {
                                caption:
                                    "Anaphase: sister chromatids separate and move to opposite poles.",
                                nodeIds: ["C"],
                            },
                            {
                                caption:
                                    "Telophase: two new nuclei form and the chromosomes decondense.",
                                nodeIds: ["D"],
                            },
                            {
                                caption:
                                    "Cytokinesis: the cytoplasm divides, producing two identical daughter cells.",
                                nodeIds: ["E"],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-supply-and-demand",
        minutesAgo: 20,
        messages: [
            {
                role: "user",
                content:
                    "Show how supply and demand set the market price with a simple chart for an economics class.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "chart",
                    language: "en",
                    title: "Supply and Demand Equilibrium",
                    summary:
                        "Demand falls as price rises, while supply rises with price. The curves cross at the equilibrium quantity of 30 units and equilibrium price of ₹50.",
                    chart: {
                        chartType: "line",
                        xLabel: "Quantity (units)",
                        yLabel: "Price (₹)",
                        series: [
                            {
                                name: "Demand",
                                data: [
                                    { label: "10", value: 90 },
                                    { label: "20", value: 70 },
                                    { label: "30", value: 50 },
                                    { label: "40", value: 30 },
                                ],
                            },
                            {
                                name: "Supply",
                                data: [
                                    { label: "10", value: 10 },
                                    { label: "20", value: 30 },
                                    { label: "30", value: 50 },
                                    { label: "40", value: 70 },
                                ],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-sales-line-to-pie",
        minutesAgo: 25,
        createdAtOffsetMinutes: 150,
        messages: [
            {
                role: "user",
                content: "Show monthly sales for Jan 40, Feb 55, Mar 70, Apr 62 as a line chart.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "chart",
                    language: "en",
                    title: "Monthly Sales",
                    summary:
                        "Sales rose steadily from January to March, then dipped slightly in April.",
                    chart: {
                        chartType: "line",
                        xLabel: "Month",
                        yLabel: "Sales (units)",
                        series: [
                            {
                                name: "Sales",
                                data: [
                                    { label: "Jan", value: 40 },
                                    { label: "Feb", value: 55 },
                                    { label: "Mar", value: 70 },
                                    { label: "Apr", value: 62 },
                                ],
                            },
                        ],
                    },
                },
            },
            {
                role: "user",
                content: "Change this to a pie chart.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "chart",
                    language: "en",
                    title: "Monthly Sales Share",
                    summary:
                        "April contributed the largest share of the four months, followed by March.",
                    chart: {
                        chartType: "pie",
                        xLabel: "Month",
                        yLabel: "Sales (units)",
                        series: [
                            {
                                name: "Sales",
                                data: [
                                    { label: "Jan", value: 40 },
                                    { label: "Feb", value: 55 },
                                    { label: "Mar", value: 70 },
                                    { label: "Apr", value: 62 },
                                ],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-quarterly-revenue",
        minutesAgo: 45,
        messages: [
            {
                role: "user",
                content: "Show quarterly revenue as a bar chart: Q1 120, Q2 150, Q3 190, Q4 170.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "chart",
                    language: "en",
                    title: "Quarterly Revenue",
                    summary:
                        "Revenue grew from Q1 to Q3 before dipping in Q4. Q3 was the strongest quarter at 190 thousand dollars.",
                    chart: {
                        chartType: "bar",
                        xLabel: "Quarter",
                        yLabel: "Revenue (USD thousands)",
                        series: [
                            {
                                name: "Revenue",
                                data: [
                                    { label: "Q1", value: 120 },
                                    { label: "Q2", value: 150 },
                                    { label: "Q3", value: 190 },
                                    { label: "Q4", value: 170 },
                                ],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-hindi-quarterly-sales",
        minutesAgo: 70,
        messages: [
            {
                role: "user",
                content:
                    "त्रैमासिक बिक्री को बार चार्ट में दिखाएँ: Q1 120, Q2 150, Q3 190, Q4 170",
            },
            {
                role: "assistant",
                visualization: {
                    type: "chart",
                    language: "hi",
                    title: "त्रैमासिक बिक्री",
                    summary:
                        "पहली तिमाही से तीसरी तिमाही तक बिक्री बढ़ी, फिर चौथी तिमाही में घटी। तीसरी तिमाही सबसे मजबूत रही।",
                    chart: {
                        chartType: "bar",
                        xLabel: "तिमाही",
                        yLabel: "बिक्री (हज़ार में)",
                        series: [
                            {
                                name: "बिक्री",
                                data: [
                                    { label: "तिमाही 1", value: 120 },
                                    { label: "तिमाही 2", value: 150 },
                                    { label: "तिमाही 3", value: 190 },
                                    { label: "तिमाही 4", value: 170 },
                                ],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-bubble-sort-explained",
        minutesAgo: 95,
        messages: [
            {
                role: "user",
                content:
                    "Explain bubble sort with a short Python example and tell me how long it takes.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "text",
                    language: "en",
                    title: "Bubble Sort Explained",
                    summary: bubbleSortSummary,
                    suggestion: {
                        label: "Animate this code",
                        prompt:
                            "Animate the execution of bubble sort on [5, 3, 8, 1] step by step",
                        reason: "An animation makes the swaps and sorted tail easier to follow.",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-bubble-sort-animation",
        minutesAgo: 120,
        messages: [
            {
                role: "user",
                content: "Animate bubble sort on [5, 3, 8, 1] step by step.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "animation",
                    language: "en",
                    title: "Bubble Sort Walkthrough",
                    summary:
                        "Bubble sort compares adjacent values and swaps them until the array is ordered.",
                    animation: {
                        animationType: "algorithm",
                        code: [
                            "for i = 0 to n-2",
                            "  for j = 0 to n-2-i",
                            "    if a[j] > a[j+1]",
                            "      swap a[j], a[j+1]",
                        ],
                        frames: [
                            {
                                caption: "Initial array before sorting.",
                                array: [5, 3, 8, 1],
                                codeLine: 1,
                            },
                            {
                                caption: "Compare 5 and 3; they are out of order.",
                                array: [5, 3, 8, 1],
                                highlights: { compare: [0, 1] },
                                codeLine: 3,
                            },
                            {
                                caption: "Swap 5 and 3.",
                                array: [3, 5, 8, 1],
                                highlights: { swap: [0, 1] },
                                codeLine: 4,
                            },
                            {
                                caption: "Compare 8 and 1; they are out of order.",
                                array: [3, 5, 8, 1],
                                highlights: { compare: [2, 3] },
                                codeLine: 3,
                            },
                            {
                                caption: "Swap 8 and 1; 8 reaches its sorted position.",
                                array: [3, 5, 1, 8],
                                highlights: { swap: [2, 3], sorted: [3] },
                                codeLine: 4,
                            },
                            {
                                caption: "The next pass moves 5 to its final position.",
                                array: [3, 1, 5, 8],
                                highlights: { swap: [1, 2], sorted: [2, 3] },
                                codeLine: 4,
                            },
                            {
                                caption: "The final swap puts the array in order.",
                                array: [1, 3, 5, 8],
                                highlights: { swap: [0, 1], sorted: [0, 1, 2, 3] },
                                codeLine: 4,
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-french-revolution-timeline",
        minutesAgo: 180,
        messages: [
            {
                role: "user",
                content: "Give me a timeline of the main events of the French Revolution.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Timeline of the French Revolution",
                    summary:
                        "The Revolution began with a financial and political crisis, ended the monarchy, and eventually led to Napoleon's rise.",
                    diagram: {
                        diagramType: "timeline",
                        mermaid:
                            "timeline\n  title French Revolution\n  1789 : Estates-General meets\n       : Storming of the Bastille\n  1791 : Constitutional monarchy\n  1792 : Republic declared\n  1793 : Louis XVI executed\n       : Reign of Terror begins\n  1799 : Napoleon takes power",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-payment-flow",
        minutesAgo: 210,
        messages: [
            {
                role: "user",
                content:
                    "Draw a flowchart for an online payment: the customer picks a plan, the gateway authorizes the card, and an approved payment provisions the account.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Online Payment Flow",
                    summary:
                        "The customer selects a plan, the gateway authorizes the card, and the account is provisioned only when the payment is approved.",
                    diagram: {
                        diagramType: "flowchart",
                        mermaid:
                            'flowchart TD\n  A["Customer selects plan"] --> B["Gateway authorizes payment"]\n  B --> C{"Approved?"}\n  C -->|Yes| D["Provision account"]\n  C -->|No| E["Show failure message"]\n  E --> F["Offer retry or another method"]',
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-http-request-sequence",
        minutesAgo: 240,
        messages: [
            {
                role: "user",
                content: "Show the sequence of an HTTP request when a browser loads an API page.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "HTTP Request Sequence",
                    summary:
                        "The browser resolves the server, opens a connection, sends the request, and renders the response after the server processes it.",
                    diagram: {
                        diagramType: "sequence",
                        mermaid:
                            "sequenceDiagram\n  participant Browser\n  participant DNS\n  participant Server\n  participant Database\n  Browser->>DNS: Resolve api.example.com\n  DNS-->>Browser: IP address\n  Browser->>Server: GET /page\n  Server->>Database: Query page data\n  Database-->>Server: Rows\n  Server-->>Browser: 200 OK + HTML\n  Browser->>Browser: Render page",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-photosynthesis-mindmap",
        minutesAgo: 270,
        messages: [
            {
                role: "user",
                content:
                    "Explain photosynthesis for a 10th-grade student and show how the inputs, outputs, and stages connect.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Photosynthesis at a Glance",
                    summary:
                        "Plants use light energy to turn carbon dioxide and water into glucose and oxygen. The light reactions make ATP and NADPH, which the Calvin cycle uses to build sugar.",
                    diagram: {
                        diagramType: "mindmap",
                        mermaid:
                            "mindmap\n  root((Photosynthesis))\n    Inputs\n      Carbon dioxide\n      Water\n      Light energy\n    Light reactions\n      Chlorophyll absorbs light\n      Water splits\n      ATP and NADPH made\n      Oxygen released\n    Calvin cycle\n      Carbon fixation\n      Sugar assembled\n    Outputs\n      Glucose\n      Oxygen",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-order-state-machine",
        minutesAgo: 300,
        messages: [
            {
                role: "user",
                content:
                    "Model the lifecycle of an online order as a state diagram, including cancellation and refunds.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Order Lifecycle",
                    summary:
                        "An order moves from pending payment to paid, then shipped and delivered. Cancellation and refund paths return it to a closed state.",
                    diagram: {
                        diagramType: "state",
                        mermaid:
                            "stateDiagram-v2\n  [*] --> Pending\n  Pending --> Paid: payment succeeds\n  Pending --> Cancelled: customer cancels\n  Paid --> Packed: warehouse picks items\n  Packed --> Shipped: courier collects\n  Shipped --> Delivered: proof of delivery\n  Delivered --> Refunded: return approved\n  Paid --> Refunded: cancel before packing\n  Cancelled --> [*]\n  Refunded --> [*]\n  Delivered --> [*]",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-dbms-transaction-states",
        minutesAgo: 315,
        messages: [
            {
                role: "user",
                content:
                    "In a DBMS, a transaction moves through several states. When it begins execution it is active. After its final statement it enters the partially committed state while the system writes logs and checks constraints. If the commit succeeds, it becomes committed and its changes are permanent. If the transaction fails, or if a rollback completes after a failure, it becomes aborted; the database restores the state from before the transaction started. A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent. From aborted, the transaction can be restarted as a new transaction. The two terminal outcomes are committed and aborted.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "DBMS Transaction States",
                    summary:
                        "A transaction starts active, becomes partially committed after its final statement, and then either commits or aborts. A rollback ends in the aborted state.",
                    diagram: {
                        diagramType: "state",
                        mermaid:
                            'stateDiagram-v2\n  [*] --> Active\n  state "Partially committed" as PartiallyCommitted\n  Active --> PartiallyCommitted: final statement\n  PartiallyCommitted --> Committed: commit succeeds\n  PartiallyCommitted --> Aborted: failure\n  Active --> Aborted: rollback completed\n  Aborted --> [*]\n  Committed --> [*]',
                    },
                    practice: {
                        title: "Rebuild the transaction state diagram",
                        instructions:
                            'The destination of the arrow labelled "rollback completed" is hidden. Choose the state a transaction reaches when that rollback completes.',
                        connections: [
                            {
                                id: "rollback-completed",
                                from: "Active",
                                to: "Aborted",
                                label: "rollback completed",
                                evidence:
                                    "A transaction that is rolled back moves to the aborted state, because its changes are undone rather than made permanent.",
                                hint: "Rollback undoes the transaction's work. It does not make the changes permanent.",
                                explanation:
                                    "Rollback undoes the transaction's changes, so the transaction ends in the aborted state. Committed is the terminal state for a successful commit.",
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-library-er-diagram",
        minutesAgo: 330,
        messages: [
            {
                role: "user",
                content:
                    "Design an ER diagram for a library with members, books, loans, and authors.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Library ER Diagram",
                    summary:
                        "Members borrow books through loans, and each book can have one or more authors. A loan belongs to exactly one member and one copy.",
                    diagram: {
                        diagramType: "er",
                        mermaid:
                            'erDiagram\n  MEMBER ||--o{ LOAN : takes\n  BOOK ||--o{ LOAN : "is borrowed in"\n  AUTHOR ||--o{ BOOK : writes\n  MEMBER {\n    string memberId PK\n    string name\n    string email\n  }\n  BOOK {\n    string isbn PK\n    string title\n    int year\n  }\n  LOAN {\n    string loanId PK\n    date borrowedOn\n    date dueOn\n    date returnedOn\n  }\n  AUTHOR {\n    string authorId PK\n    string name\n  }',
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-shapes-class-diagram",
        minutesAgo: 360,
        messages: [
            {
                role: "user",
                content:
                    "Show an OOP class diagram for shapes with area and perimeter, including circle and rectangle.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Shape Class Hierarchy",
                    summary:
                        "Circle and Rectangle inherit from a common Shape interface and each implements area and perimeter.",
                    diagram: {
                        diagramType: "class",
                        mermaid:
                            'classDiagram\n  class Shape {\n    <<interface>>\n    +area() float\n    +perimeter() float\n  }\n  class Circle {\n    +float radius\n    +area() float\n    +perimeter() float\n  }\n  class Rectangle {\n    +float width\n    +float height\n    +area() float\n    +perimeter() float\n  }\n  Shape <|.. Circle\n  Shape <|.. Rectangle',
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-study-plan-gantt",
        minutesAgo: 390,
        messages: [
            {
                role: "user",
                content:
                    "Create a Gantt chart for a two-week study plan: revision Jan 1-6, algebra Jan 3-8, biology Jan 7-12.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Two-Week Study Plan",
                    summary:
                        "Revision starts first, algebra overlaps from January 3, and biology carries the plan through January 12.",
                    diagram: {
                        diagramType: "gantt",
                        mermaid:
                            "gantt\n  title Two-Week Study Plan\n  dateFormat YYYY-MM-DD\n  axisFormat %b %d\n  section Study\n  Revision :a1, 2024-01-01, 6d\n  Algebra :a2, 2024-01-03, 6d\n  Biology :a3, 2024-01-07, 6d",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-support-journey",
        minutesAgo: 420,
        messages: [
            {
                role: "user",
                content:
                    "Map the customer journey for contacting support about a late delivery.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "Support Journey for a Late Delivery",
                    summary:
                        "The customer notices the delay, contacts support, waits for an update, and finishes with either a delivery or a refund.",
                    diagram: {
                        diagramType: "journey",
                        mermaid:
                            "journey\n  title Late Delivery Support Journey\n  section Report\n    Notice the delay: 2: Customer\n    Find the support link: 3: Customer\n    Describe the problem: 3: Customer\n  section Resolve\n    Support checks the courier: 4: Agent\n    Customer receives an update: 5: Customer\n    Delivery or refund confirmed: 5: Agent, Customer",
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-water-cycle-animation",
        minutesAgo: 450,
        messages: [
            {
                role: "user",
                content: "Animate the water cycle step by step for a school presentation.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "animation",
                    language: "en",
                    title: "The Water Cycle",
                    summary:
                        "Water evaporates, condenses into clouds, falls as precipitation, and collects before the cycle repeats.",
                    animation: {
                        animationType: "process",
                        mermaid:
                            'flowchart LR\n  A["Evaporation"] --> B["Condensation"]\n  B --> C["Precipitation"]\n  C --> D["Collection"]\n  D --> A',
                        frames: [
                            {
                                caption: "Heat from the sun turns surface water into vapour.",
                                nodeIds: ["A"],
                            },
                            {
                                caption: "The vapour cools and forms tiny cloud droplets.",
                                nodeIds: ["B"],
                            },
                            {
                                caption: "Droplets join and fall as rain, snow, or hail.",
                                nodeIds: ["C"],
                            },
                            {
                                caption: "Water collects in rivers, lakes, and soil, and the cycle repeats.",
                                nodeIds: ["D", "A"],
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-water-cycle-diagram",
        minutesAgo: 465,
        messages: [
            {
                role: "user",
                content:
                    "The water cycle moves water through the environment. Heat from the sun causes evaporation, turning liquid water from oceans, lakes, and soil into water vapour. As the vapour rises and cools, condensation turns it into tiny droplets that form clouds. When the droplets grow heavy, precipitation falls as rain, snow, or hail. The water then collects in rivers, lakes, and underground stores, a process called collection, and the cycle begins again with evaporation.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "diagram",
                    language: "en",
                    title: "The Water Cycle",
                    summary:
                        "Water evaporates, condenses into clouds, falls as precipitation, and collects before the cycle repeats.",
                    diagram: {
                        diagramType: "flowchart",
                        mermaid:
                            'flowchart LR\n  A["Evaporation"] -->|"water vapour rises"| B["Condensation"]\n  B -->|"droplets grow heavy"| C["Precipitation"]\n  C -->|"water returns to land"| D["Collection"]\n  D -->|"heat from the sun"| A',
                    },
                    practice: {
                        title: "Rebuild the water cycle",
                        instructions:
                            'The destination of the arrow labelled "droplets grow heavy" is hidden. Choose the stage that follows.',
                        connections: [
                            {
                                id: "droplets-grow-heavy",
                                from: "B",
                                to: "C",
                                label: "droplets grow heavy",
                                evidence:
                                    "When the droplets grow heavy, precipitation falls as rain, snow, or hail.",
                                hint: "The droplets are in clouds. What falls when they become too heavy to stay there?",
                                explanation:
                                    "When cloud droplets grow heavy, they fall as precipitation. Collection happens after the water reaches the ground.",
                            },
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-plan-comparison-table",
        minutesAgo: 480,
        messages: [
            {
                role: "user",
                content:
                    "Compare the Free, Pro, and Team plans: Free is ₹0 with 2 GB, Pro is ₹12 with 100 GB, Team is ₹30 with 1 TB.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "table",
                    language: "en",
                    title: "Plan Comparison",
                    summary:
                        "The three plans differ mainly in price and storage, from a free 2 GB tier to a 1 TB team tier.",
                    table: {
                        columns: ["Plan", "Price", "Storage", "Best for"],
                        rows: [
                            ["Free", "₹0", "2 GB", "Trying the product"],
                            ["Pro", "₹12", "100 GB", "Individual projects"],
                            ["Team", "₹30", "1 TB", "Shared team libraries"],
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-kannada-plan-table",
        minutesAgo: 510,
        messages: [
            {
                role: "user",
                content: "ಯೋಜನೆಗಳನ್ನು ಹೋಲಿಸಿ: ಉಚಿತ ₹0 ಮತ್ತು 2 GB, ಪ್ರೊ ₹12 ಮತ್ತು 100 GB, ಟೀಮ್ ₹30 ಮತ್ತು 1 TB.",
            },
            {
                role: "assistant",
                visualization: {
                    type: "table",
                    language: "kn",
                    title: "ಯೋಜನೆಗಳ ಹೋಲಿಕೆ",
                    summary:
                        "ಯೋಜನೆಗಳು ಮುಖ್ಯವಾಗಿ ಬೆಲೆ ಮತ್ತು ಸಂಗ್ರಹಣೆಯಲ್ಲಿ ಭಿನ್ನವಾಗಿವೆ. ಉಚಿತ ಯೋಜನೆ ಪ್ರಯತ್ನಕ್ಕೆ, ಪ್ರೊ ವೈಯಕ್ತಿಕ ಕೆಲಸಕ್ಕೆ ಮತ್ತು ಟೀಮ್ ಹಂಚಿಕೊಂಡ ಗ್ರಂಥಾಲಯಕ್ಕೆ ಸೂಕ್ತವಾಗಿದೆ.",
                    table: {
                        columns: ["ಯೋಜನೆ", "ಬೆಲೆ", "ಸಂಗ್ರಹಣೆ", "ಯಾರಿಗೆ"],
                        rows: [
                            ["ಉಚಿತ", "₹0", "2 GB", "ಪ್ರಯತ್ನಿಸಲು"],
                            ["ಪ್ರೊ", "₹12", "100 GB", "ವೈಯಕ್ತಿಕ ಯೋಜನೆಗಳು"],
                            ["ಟೀಮ್", "₹30", "1 TB", "ತಂಡದ ಕೆಲಸ"],
                        ],
                    },
                },
            },
        ],
    },
    {
        threadId: "demo-hindi-photosynthesis",
        minutesAgo: 540,
        messages: [
            {
                role: "user",
                content: "कक्षा 10 के छात्र के लिए प्रकाश संश्लेषण समझाइए।",
            },
            {
                role: "assistant",
                visualization: {
                    type: "text",
                    language: "hi",
                    title: "प्रकाश संश्लेषण",
                    summary:
                        "**यह क्या है:** पौधे सूर्य के प्रकाश की ऊर्जा से कार्बन डाइऑक्साइड और पानी को ग्लूकोज और ऑक्सीजन में बदलते हैं। **कैसे होता है:** क्लोरोफिल प्रकाश सोखता है, पानी टूटता है और ऑक्सीजन निकलती है; फिर कैल्विन चक्र कार्बन डाइऑक्साइड से शर्करा बनाता है। **क्यों ज़रूरी है:** यह पौधों का भोजन बनाता है और वायुमंडल में ऑक्सीजन देता है।",
                },
            },
        ],
    },
];

export const exampleThreadIds = exampleThreads.map((thread) => thread.threadId);
