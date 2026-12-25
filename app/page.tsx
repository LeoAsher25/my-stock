import data from "../public/data.json";
import notes from "../data/notes.json";
import Screener from "./screener";
import type { Notes, ScreenerData } from "../lib/data";

export default function Page() {
  return <Screener data={data as ScreenerData} notes={notes as Notes} />;
}
