title Verify the handoff record
(*) --> "Check the dispatch entry
核对发运记录" as check
check --> if "Are both copies signed?
是否已签字？" as signed then
-->[yes] "Archive the signed copies"
else
-->[no] "Ask for a signed copy"
endif
--> (*)
