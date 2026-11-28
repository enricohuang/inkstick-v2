@startuml
title Changeover indicators
concise "Command feed" as feed
rectangle "Drive phase" as drive
robust "Position" as position
@0
feed is Queue
drive is Armed #back:aliceblue
position is Near
@5
feed is "Open: pending" #back:lightcyan;line:navy|teal : Compare motor current
drive is Moving #back:mintcream;line:darkgreen
position is {Near,Far} #lightgrey
@12
feed is Completed #back:honeydew
drive is Settled
position is Far
@16
@enduml
