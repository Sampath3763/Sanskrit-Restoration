from deep_translator import GoogleTranslator
import gradio as gr
from gtts import gTTS

# Translation function
def translate_text(text):
    if not text.strip():
        return ""
    translator = GoogleTranslator(source='auto', target='en')
    return translator.translate(text)

# Text to speech
def speak_text(text, output_file="speech.mp3"):
    if not text.strip():
        return None

    file_path = output_file
    tts = gTTS(text=text, lang="en")
    tts.save(file_path)

    return file_path

# UI
with gr.Blocks() as demo:

    gr.Markdown("# Sanskrit to English Translator")
    gr.Markdown("Type Sanskrit text and translate it into English. You can also listen to the translated output.")

    with gr.Row():

        sans_input = gr.Textbox(
            label="Sanskrit Text",
            lines=6,
            placeholder="Enter Sanskrit sentence here..."
        )

        eng_output = gr.Textbox(
            label="English Translation",
            lines=6
        )

    with gr.Row():
        translate_btn = gr.Button("Translate")
        speak_btn = gr.Button("Read English Text")

    audio_output = gr.Audio(label="Audio Output", autoplay=True)

    translate_btn.click(
        translate_text,
        inputs=sans_input,
        outputs=eng_output
    )

    speak_btn.click(
        speak_text,
        inputs=eng_output,
        outputs=audio_output
    )

if __name__ == "__main__":
    demo.launch()