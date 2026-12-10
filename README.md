# ICONSimulator
A simulator for the CEMCORP / Burroughs / ICON computer

The Unisys (previously CEMCORP and Burroughs) ICON was an networked computer system designed and built for the Ontario Ministry of Education. Running a customized version of the QNX Unix-like operating system on a mainboard based around the Intel 80186 CPU, it was used in Ontario schools from 1984 through 1994. Today, hardware and especially software from the ICON is vanishingly rare.

My own experience with the ICON is extremely limited; I recall using an ICON II on two occasions circa 1992, for perhaps a total of two hours. However, it made enough of an impression on me that over the years I have occasionally returned to searching for any news about them. Given the rarity of extant hardware and software I knew it would be next to impossible to ever obtain a working ICON system for my collection, and for many years that was where I had to leave things.

Improvements in AI code-generation capabilities led me to finally begin work on a simulator in mid-February of 2026. Since no publicly-available software was available and I had no access to original hardware, I elected to forgo attempting an emulator and work up a simulator. The simulator would concentrate on the look-and-feel of the original machine without attempting to exactly replicate its functionality. I began by cleaning up a few of the existing photos of the hardware, then superimposing a simulated screen over photos of the monitors of either a CEMCORP/Burroughs ICON or an ICON II. The boot-up and login screens are heavily cribbed from photos and video of running ICON computers, followed by an application menu reminiscent of old-school DOS batch file menus from the 1980s and early 1990s. It was important to include an on-screen keyboard and trackball to enhance the sensation of using the real hardware, and work continues on both.

Photos were sourced from:
https://jacobfilipp.com/icon/
https://vintagecomputer.ca/the-burroughs-icon-computer/
https://jasoneckert.github.io/myblog/icon-computer/
https://www.yergens.net/blog1/unisysburroughs-icon-bionic-beaver

The most significant missing pieces of the ICON's history, however, are the software. I scoured posts in various forums looking for software that was available on the platform and put together a list to add into the simulator. I suspect some recollections were confused with DOS PCs of the era or were only available in the ICON's MS-DOS, but I decided to err on the side of more software given the lack of original disk images, borrowed a page from the archive.org playbook and embedded emulators for DOS and Commodore 64 versions of educational games that users recalled (or similar educational games).

For many months I worked on all of this privately with the intention of releasing it when I felt it was suitably complete, but I've been using free AI accounts and have been severely limited in the progress I was able to make. When I read about Santo Nucifora's work with Dani Sarfati on both converting an ICON workstation into a standalone LexICON server/workstation combination (https://vintagecomputer.ca/unisys-icon-converted-to-a-solo-workstation/) and a true emulator for both devices (https://github.com/danifunker/icon-emu) I decided to make my own simulator work publicly available, given that it may soon be obsolete. Currently, the emulator is limited by the perennial lack of free availability of the software, so I think there is still some utility in the simulator.
