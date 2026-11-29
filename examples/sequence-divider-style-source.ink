@startuml
skinparam SequenceDividerFontName Monospaced
<style>
sequenceDiagram {
  separator {
    BackgroundColor #e4eef8
    LineColor #18799b
    LineThickness 2
    LineStyle 7-2
    FontColor #164469
    FontSize 21
    FontStyle bold
    HorizontalAlignment left
  }
}
</style>
participant Desk
participant Tray
Desk -> Tray: Verify the reference number
== Archive the signed receipt\nRecord the filing date ==
Tray --> Desk: Confirm custody
@enduml
