import Image from "next/image";
import { IMAGES } from "../lib/site";

export default function Photo({ n, first }) {
  const [file, width, height, alt] = IMAGES[n - 1];
  return <Image className="photo" src={`/images/${file}.jpg`} alt={alt} width={width} height={height} sizes="(max-width: 900px) 100vw, 860px" {...(first && { loading: "eager", fetchPriority: "high" })} />;
}
