import { Navigation } from "@/components/navigation";
import { SignatureName } from "@/components/signature-name";
import { Webring } from "@/components/webring";

/**
 * Header contents: webring (top right), masthead and navigation.
 */
export function Intro() {
  return (
    <>
      <div className="header-utility">
        <Webring />
      </div>
      <h1 className="masthead">
        <SignatureName />
      </h1>
      <Navigation />
    </>
  );
}
