import emailjs from "@emailjs/browser";

export async function notifyAdmin({fullName, organization, email}){
    const serviceId = process.env.REACT_APP_EMAILJS_SERVICE_ID;
    const templateId = process.env.REACT_APP_EMAILJS_TEMPLATE_ID;
    const publicKey = process.env.REACT_APP_EMAILJS_PUBLIC_KEY;

    if (!serviceId || !templateId || !publicKey){
        console.warn("EmailJS is not configured; skipping admin notification");
        return false;
    }

    try{
        await emailjs.send(
            serviceId,
            templateId,
            {
                applicant_name: fullName,
                applicant_org: organization,
                applicant_email: email,
                request_at: new Date().toLocaleString(),
                approval_link:`${window.location.origin}/admin/approvals`,
            },
            { publicKey }
        );
        return true;
    } catch (err){
        console.warn("Unable to send notification:", err);
        return false;
    }
}