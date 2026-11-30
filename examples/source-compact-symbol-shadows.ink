title Resume a receipt handoff
<style>
circle {
  Shadowing 5.5
}
start {
  Shadowing 0
}
history {
  Shadowing 8
  BackgroundColor LightBlue
}
fork {
  Shadowing 4
  BackgroundColor SeaGreen
}
</style>
state Gate <<fork>>
state Recall <<history>>
state Review
[*] --> Gate
Gate --> Recall
Gate --> Review
Recall --> Review : resume the handoff
Review --> [*]
