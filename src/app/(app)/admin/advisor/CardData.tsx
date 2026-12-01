"use client";
import { useState } from "react";
import TabBar from "@/components/Tab/Tab";
import CardsUpload from "./CardsUpload";
import RulesUpload from "./RulesUpload";
import MilestonesUpload from "./MilestonesUpload";

const tabs = [
  { label: "Cards", value: "cards" },
  { label: "Rules", value: "rules" },
  { label: "Milestones", value: "milestones" },
];

/** Card data uploads (cards → rules → milestones), grouped under one admin tab. */
const CardData = () => {
  const [selected, setSelected] = useState("cards");

  return (
    <div className="flex flex-col gap-2">
      <TabBar value={selected} tabs={tabs} onChange={setSelected} />
      {selected === "cards" && <CardsUpload />}
      {selected === "rules" && <RulesUpload />}
      {selected === "milestones" && <MilestonesUpload />}
    </div>
  );
};

export default CardData;
