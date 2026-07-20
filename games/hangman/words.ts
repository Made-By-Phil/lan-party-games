export type Topic = "mixed" | "places" | "things" | "movies";

export const WORDS: Record<Exclude<Topic, "mixed">, string[]> = {
  places: ["NEW ZEALAND", "GRAND CANYON", "SAN FRANCISCO", "MOUNT FUJI", "COSTA RICA", "THE MOON"],
  things: ["ROLLER COASTER", "TOOTHBRUSH", "PIZZA SLICE", "FIRE TRUCK", "TENNIS RACKET", "PAPER CLIP"],
  movies: ["THE LION KING", "BACK TO THE FUTURE", "SPIDER MAN", "THE MATRIX", "JURASSIC PARK", "TOY STORY"],
};

export const pickWord = (topic: Topic): { topic: string; answer: string } => {
  const pools = topic === "mixed" ? Object.entries(WORDS) : [[topic, WORDS[topic]] as const];
  const [key, words] = pools[Math.floor(Math.random() * pools.length)]!;
  return { topic: key === "places" ? "Places" : key === "things" ? "Things" : "Movies", answer: words[Math.floor(Math.random() * words.length)]! };
};
