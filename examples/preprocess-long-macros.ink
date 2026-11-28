!definelong DISPATCH(ITEM, STATUS = "Ready")
Intake -> Review : ITEM STATUS
Review --> Intake : archived
!enddefinelong
DISPATCH(Receipt, queued)
