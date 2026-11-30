@startuml
title Dock signal status
sprite $signal <svg viewBox="0 0 18 12">
  <path d="M1 2h16v8H1z" fill="#347569"/>
  <path d="M5 6h8" stroke="#ffffff" stroke-width="2"/>
</svg>
class "Gate <$signal*0.5>" as Gate
class Review
Gate --> Review
@enduml
