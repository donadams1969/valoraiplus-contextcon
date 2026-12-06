"""Assemble the upgraded demo segments and narration into the final video."""

from pathlib import Path
import subprocess

ROOT = Path("/home/ubuntu/valoraiplus-contextcon/video")
RAW = ROOT / "raw_v2"
NARR = ROOT / "narration_v2"
WORK = ROOT / "build_v2"
WORK.mkdir(exist_ok=True)

# (raw name, narration, start offset seconds, start freeze seconds)
SEGMENTS = [
    ("seg01_intro", "s1_intro.wav", 0.40, 0.0),
    ("seg02_home", "s2_home.wav", 0.30, 0.0),
    ("seg03_decision", "s3_decision.wav", 1.60, 0.0),
    ("seg04_trace", "s4_trace.wav", 1.70, 0.0),
    ("seg05_verify", "s5_verify.wav", 1.60, 0.0),
    ("seg06_tamper", "s6_tamper.wav", 1.60, 0.0),
    ("seg07_benchmark", "s7_benchmark.wav", 4.40, 0.0),
    ("seg08_resume", "s8_resume.wav", 0.70, 8.0),
    ("seg09_close", "s9_close.wav", 0.30, 0.0),
]
PAD = 0.45


def duration(path: Path) -> float:
    return float(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(path),
            ]
        ).decode()
    )


def run(args: list[str]) -> None:
    print(" ".join(args))
    subprocess.run(args, check=True)


def main() -> None:
    concat_lines: list[str] = []
    total = 0.0
    for index, (name, narration, offset, freeze) in enumerate(SEGMENTS):
        video = RAW / f"{name}.webm"
        audio = NARR / narration
        target = duration(audio) + PAD + freeze
        total += target
        out = WORK / f"{index + 1:02d}_{name}.mp4"

        if name == "seg08_resume":
            # Hold a loaded paused-page still, then play the real click and trace.
            still = WORK / "seg08_paused.png"
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", "0.90", "-i", str(video), "-frames:v", "1", str(still)],
                check=True,
            )
            hold = 8.8
            target = duration(audio) + 0.8
            total += target - (duration(audio) + PAD + freeze)
            video_filter = (
                f"[0:v]scale=1920:1080:flags=lanczos,fps=25,trim=duration={hold},setpts=PTS-STARTPTS[still];"
                "[1:v]scale=1920:1080:flags=lanczos,fps=25,setpts=PTS-STARTPTS[vid];"
                "[still][vid]concat=n=2:v=1:a=0,"
                f"tpad=stop_mode=clone:stop_duration=2,format=yuv420p,fade=t=out:st={target - 0.8:.2f}:d=0.8[v]"
            )
            audio_filter = (
                f"[2:a]aresample=48000,apad=pad_dur=0.8,afade=t=out:st={target - 0.5:.2f}:d=0.5[a]"
            )
            run(
                [
                    "ffmpeg",
                    "-y",
                    "-v",
                    "error",
                    "-loop",
                    "1",
                    "-t",
                    f"{hold}",
                    "-i",
                    str(still),
                    "-ss",
                    f"{offset:.2f}",
                    "-i",
                    str(video),
                    "-i",
                    str(audio),
                    "-filter_complex",
                    f"{video_filter};{audio_filter}",
                    "-map",
                    "[v]",
                    "-map",
                    "[a]",
                    "-t",
                    f"{target:.3f}",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "medium",
                    "-crf",
                    "20",
                    "-pix_fmt",
                    "yuv420p",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    str(out),
                ]
            )
            concat_lines.append(f"file '{out.name}'")
            print(f"  {out.name}: {target:.2f}s (hold {hold}s)")
            continue

        video_filter = "[0:v]scale=1920:1080:flags=lanczos"
        if freeze:
            video_filter += f",tpad=start_duration={freeze}:start_mode=clone"
        video_filter += ",fps=25,tpad=stop_mode=clone:stop_duration=12,format=yuv420p"
        if index == 0:
            video_filter += ",fade=t=in:st=0:d=0.7"
        if index == len(SEGMENTS) - 1:
            video_filter += f",fade=t=out:st={target - 0.8:.2f}:d=0.8"
        video_filter += "[v]"

        audio_filter = f"[1:a]aresample=48000,apad=pad_dur={PAD},afade=t=out:st={target - 0.5:.2f}:d=0.5[a]"

        run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-ss",
                f"{offset:.2f}",
                "-i",
                str(video),
                "-i",
                str(audio),
                "-filter_complex",
                f"{video_filter};{audio_filter}",
                "-map",
                "[v]",
                "-map",
                "[a]",
                "-t",
                f"{target:.3f}",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                "48000",
                "-ac",
                "2",
                str(out),
            ]
        )
        concat_lines.append(f"file '{out.name}'")
        print(f"  {out.name}: {target:.2f}s")

    list_path = WORK / "concat.txt"
    list_path.write_text("\n".join(concat_lines) + "\n")
    final = ROOT / "ValorAiAgent_ContextCon_Demo.mp4"
    run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_path),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            "-metadata",
            "title=ValorAiAgent++ — Show Your Work. Then Prove It.",
            str(final),
        ]
    )
    print(f"final: {final} ({duration(final):.2f}s; planned {total:.2f}s)")


if __name__ == "__main__":
    main()
