@startuml
skinparam title {
  BackgroundColor Navy
  FontColor #?navy:ivory
  FontSize 28
  FontStyle 725
}
skinparam {
  HeaderFontColor Teal
  FooterFontStyle italic
  CaptionFontSize 18
}
skinparam LegendFontColor Maroon
title Dispatch review
header SERVICE DESK
caption Incoming parcels
footer Internal handoff
legend Check the routing label.
Clerk -> Desk: Record destination
@enduml
