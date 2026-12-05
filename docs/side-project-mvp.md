# Side project: MVP note (the user, 2026-12-04, verbatim)

Read together with `HANDOFF.md` (the user: this note is clearer about what we want to reach; the handoff has more detail). Both move to the new repo once it exists.

MVP for our idea:
    * web UI that has two main functionlaities:
        * Notion-like setup for:
            * documentations
            * meetings notes
            * manuals/guides
            * action items page
        * Jira-like setup for:
            * task-management (epics split to stories, not more then this neuance)
    * what i imagine these will look like at the MVP level:
        * Notion-like setup:
            * the most basic object would be a page, which will have by default an ID, and a title
            * for now i truely imagine these four main pages / sections:
                * documentations
                * meetings notes
                * manuals/guides
                * action items page
            * some kind of pane that let's me access all of these
            * each of these will be a page. the first three would be simply a page w/ a title and just a DB on the full page (like a DB in notion). i would be able to insert and remove columns, and columns would have at the very minimum these possible types: text (which will basically be a cell that is a page, like in notion, that u can extend a single page; there for example i'll be able to insert the "content" of this row), dates (no need for time support), status (e..g, not started/in progress/done); note_type (which is basically can be used like status only w/ diff categories) for now i'm not sure if there's a need for any other support (but perhaps i don't have all the scenarios; perhaps this is where grillme might help); the last one (action items page) would be split into four sections, each contain a title (important & urgent, important & not urgent, and + 2 other), and below it a table that is filterred only to items that has this category marked under "priority column"
            * i'd like as well all of these row objects (not sure if the page is the object or the row in the DB is) - i'd like them to be the "same" in principle, so they would in principle all like in the same DB, but only their different "types" (e.g., action item, doc, manual) -> would lead them to "go" into different tables.
            * important to note: while i'm describing how i'll use it, and therefore the MVP, you'll need to think of how to implement it. i don't need YOU to do all the setups of the differnet pages, but rather, create a sw that would make it possible for me to setup these pages.
        * Jira-like setup:
            * less about how to construct it and more about what i need:
                * the system will revolve around sprints (for which i can define the time)
                * the most basic element would be a story, over it an epic. no need for projects, etc.
                * these will exist for any story/epic:
                    * id (that i'll be able to set it's prefix, e.g. DINNER-{id})
                    * assigned to
                    * created date
                    * story points (the epic would contain a summation of all epic story points)
                    * a "sprint" column, that shows if this story in our current / past / future sprints or is it in the backlog (anything that's not linked to a sprint)
                    * a title and a page that i can insert the content
                    * an integration to github, so that if the branch i'm working on contains the initial identifier of the ticket, then automatically i could see under the "branch" in the story, a link to the branch
                    * priority (which i would be able to change using drag and drop; so it wouldn't be "absolute" priority, but just going to be relative to the other stories)
        * preferably this jira-like and notion-like would be built on the same "infra" so i can quickly jump between them and link as well easily between them.
        * i guess more sense that it'll sit in a separate repo, as it's not "dinner-table" but rather a separate app that replaces the current TODO + this obsidian in which i'm writing this message.
        * the main objective is to create me a tool for documentation like here in obsidian, but to increase it's convenience (tables w/ properties in obsidian are not that conveinent / clear) + a nicer way to setup tasks w/ subtasks that will allow me to prioritizae my work, to plan ahead, to better connect my work to git (using the branches)
        * i jotted down this pretty quickly, and i do NOT expect it to contain the full details not even close. but perhaps this together w/ the handoff (i think honestly, even though that the handoff contains details, this shorter "doc" is clearer in terms of what we want to reach), it's a good start. i guess skills like grillme would make it more clear what we do and do not want. i'd like to leverage skills as much as possible (Max Pro UI skill for sure, other UI skills if u find anything better), i don't mind using external platforms, but only if there are no "small letters" that would make us dependent on other platforms, nor do i wanna share anything w/ small uknown apps (e.g., i don't want my full plan to be "sent" to some app that's hosted somewhere). but if there are o/s code that we could use to implement some of these functionalities (honestly i'd expect that there is) than of course - no need to "invent" everything from scratch.
