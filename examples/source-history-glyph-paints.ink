title Resume a receipt inspection
skinparam DefaultFontSize 18
<style>
history {
  BackgroundColor LightBlue
  LineColor SeaGreen
  FontSize 26
  FontColor DarkBlue
}
</style>
state "Receipt inspection" as Inspection {
  state Shallow <<history>>
  state Deep <<history*>>
  state Queued
  state Checking
  Shallow --> Queued : recover the current queue
  Deep --> Checking : recover nested work
  Queued --> Checking : begin the inspection
}
