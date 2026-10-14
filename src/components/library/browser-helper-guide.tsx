import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'

export function BrowserHelperGuide() {
  return (
    <section
      aria-labelledby="browser-helper-heading"
      className="flex flex-col gap-4"
    >
      <Separator />
      <div className="flex flex-col gap-2">
        <h3 id="browser-helper-heading" className="font-medium">
          Instagram browser helper
        </h3>
        <p className="text-sm text-muted-foreground">
          Use this optional Chrome/Edge extension when the app’s static capture
          misses carousel images. It captures one open Instagram post, follows
          its slides and downloads the largest exposed, uncropped CDN images.
          You review the files before attaching them to the library.
        </p>
      </div>
      <Button
        variant="outline"
        className="self-start"
        nativeButton={false}
        render={<a href="/browser-helper.zip" download />}
      >
        <Download data-icon="inline-start" />
        Download browser helper
      </Button>
      <div className="flex flex-col gap-2 text-sm">
        <h4 className="font-medium">Install once</h4>
        <ol className="list-decimal pl-5 flex flex-col gap-2">
          <li>Download the ZIP and extract it into a folder you will keep.</li>
          <li>
            In Chrome or Edge, open Extensions → Manage extensions. Turn on
            Developer mode, choose Load unpacked and select the extracted
            folder.
          </li>
          <li>
            Pin Personal Library — Instagram capture to your browser toolbar.
            Use the browser where you installed the helper.
          </li>
        </ol>
        <h4 className="mt-2 font-medium">Capture a post</h4>
        <ol className="list-decimal pl-5 flex flex-col gap-2">
          <li>
            In the library, open the item’s details → Capture & uploads → Image
            capture and video recording → Connect browser for images & slides.
            Copy the one-post pairing code; it expires after ten minutes.
          </li>
          <li>
            Open that same Instagram post in Chrome/Edge. Open the helper from
            your toolbar, paste the code and choose Capture carousel images.
          </li>
          <li>
            Keep the popup open while it captures. Review the images, then
            choose Attach to paired post. Return to the library and refresh
            captured media.
          </li>
        </ol>
      </div>
      <p className="text-sm text-muted-foreground">
        Static images do not wait for video playback. For an actual playing
        video in the same slide, the helper checks this page every 20 seconds
        for its cover. It waits for the loaded video duration plus 40 seconds,
        up to 30 minutes; unknown duration uses that bound. If playback needs a
        click, stop capture, finish playback in Instagram, then reopen the
        helper. Clicking outside the popup closes it and stops capture. To save
        video playback, use Start recording in the item’s details separately.
      </p>
      <p className="text-sm text-muted-foreground">
        To update an installed helper, extract the new ZIP into the same folder
        and choose Reload on its card in Manage extensions. Downloading or
        installing the helper does not start a capture.
      </p>
    </section>
  )
}
